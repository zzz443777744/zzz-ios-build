<template>
  <view class="page">
    <view class="title">绑定设备</view>
    <view class="tip">扫描包装盒上的二维码，或手动输入绑定码</view>

    <view class="scan-area" @click="doScan">
      <view class="scan-icon">📷</view>
      <text class="scan-text">点击扫码绑定</text>
    </view>

    <view class="divider"><text class="divider-text">或手动输入</text></view>

    <view class="input-row">
      <text class="label">绑定码</text>
      <input class="input" v-model="codeInput" placeholder="粘贴扫码内容或手填 JSON" />
    </view>

    <view class="input-row">
      <text class="label">设备别名</text>
      <input class="input" v-model="aliasInput" placeholder="可选, 如'我的408'" />
    </view>

    <button class="bind-btn" @click="doBind" :disabled="binding">
      {{ binding ? '绑定中…' : '确认绑定' }}
    </button>

    <view class="help">
      <text class="help-sub">同一张主码只允许 1 台主手机绑定，第二台扫码绑定后会成为新归属，旧手机（无论在后台还是关机）下次打开都会自动解绑失效；共享码同样只允许 1 台共享手机</text>
    </view>

    <button class="back-btn" @click="goBack">返回</button>
  </view>
</template>

<script>
// 绑定校验: 用 APP 账号试连一次 EMQX(WSS), 并读 car/<dev>/online 的 retained 值判断设备在线
import { parseBindCode, probeAppLogin, genOwnerToken } from "@/utils/cloud.js";

export default {
  data() {
    return {
      codeInput: "",
      aliasInput: "",
      binding: false
    };
  },
  methods: {
    goBack() {
      uni.navigateBack();
    },
    doScan() {
      uni.scanCode({
        onlyFromCamera: false,
        scanType: ["qrCode"],
        success: (res) => {
          this.codeInput = res.result || "";
          if (this.codeInput) {
            uni.showToast({ title: "扫码成功", icon: "success" });
          }
        },
        fail: () => {
          uni.showToast({ title: "扫码取消", icon: "none" });
        }
      });
    },
    async doBind() {
      if (this.binding) return;
      const raw = (this.codeInput || "").trim();
      if (!raw) {
        return uni.showToast({ title: "请扫码或输入绑定码", icon: "none" });
      }

      const parsed = parseBindCode(raw);
      if (!parsed) {
        return uni.showToast({ title: "绑定码格式错误", icon: "none" });
      }

      const host = String(parsed.h).trim();
      const port = Number(parsed.p) || 8084;
      const dev = String(parsed.d).trim();
      const appUser = String(parsed.a).trim();
      const appPass = String(parsed.k);
      const shareUser = parsed.sa ? String(parsed.sa).trim() : "";
      const sharePass = parsed.sk != null ? String(parsed.sk) : "";
      const bleKey = parsed.b ? String(parsed.b).trim() : "";
      const isShare = !(shareUser && sharePass);   // 无共享授权字段 = 家人用的共享绑定码
      const params = { host, port, dev, appUser, appPass, shareUser, sharePass, bleKey, isShare };
      this.binding = true;

      try {
        uni.showLoading({ title: "校验账号与设备…", mask: true });
        const res = await probeAppLogin(params);
        uni.hideLoading();

        if (!res || !res.authOk) {
          return uni.showModal({
            title: "绑定失败",
            content: "无线连接被拒绝: 账号或密码不正确, 或手机网络无法访问服务器。" + ((res && res.reason) ? ("\n" + res.reason) : ""),
            showCancel: false
          });
        }
        if (!res.online) {
          // 账号有效但设备当前不在线: 允许先绑定(设备上线后可控制), 给明确提示
          uni.showModal({
            title: "设备离线",
            content: "账号校验通过, 但车辆当前不在线(online≠1)。绑定后待车辆上线即可控制, 是否继续?",
            success: (r) => { if (r.confirm) this.saveDevice(params); }
          });
        } else {
          this.saveDevice(params);
        }
      } catch (e) {
        uni.hideLoading();
        uni.showToast({ title: "校验失败, 请检查网络", icon: "none" });
      } finally {
        this.binding = false;
      }
    },
    saveDevice({ host, port, dev, appUser, appPass, shareUser, sharePass, bleKey, isShare }) {
      // ⚠️ 换绑到另一台车: 必须清掉蓝牙缓存并断开, 否则首页仍直连旧车 MAC,
      //   开蓝牙控车时"锁车/启动"会发给旧车, 而空调走 4G 发给新车 —— 两条通道指向不同车辆
      const prev = uni.getStorageSync("currentDev") || {};
      const changed = prev && prev.dev && (prev.host !== host || prev.dev !== dev);
      if (changed) {
        const oldId = uni.getStorageSync("bleAutoDeviceId");
        uni.removeStorageSync("bleToken");
        uni.removeStorageSync("bleAutoDeviceId");
        uni.removeStorageSync("bleAuto");
        if (oldId) {
          try { uni.closeBLEConnection({ deviceId: oldId, success() {}, fail() {} }); } catch (e) {}
        }
      }
      // 绑定归属令牌: 同车同角色同主账号重新扫码沿用旧令牌, 其余情况生成新随机令牌
      // claimPending=true → 首页连上后立即向设备发 owner_claim, 设备保存后旧手机会因指纹不匹配自动解绑
      // 主手机新绑定会置 shareRevokePending=true, 归属确认后自动清除旧共享手机权限
      const sameBinding = !!(prev && prev.host === host && prev.dev === dev && prev.ownerToken
        && (!!prev.isShare === !!isShare) && prev.appUser === appUser);
      const ownerToken = sameBinding ? String(prev.ownerToken) : genOwnerToken();
      const device = {
        host, port, dev, appUser, appPass,
        shareUser: shareUser || "",
        sharePass: sharePass || "",
        bleKey: bleKey || "",
        isShare: !!isShare,
        ownerToken,
        claimPending: true,
        shareRevokePending: (!isShare && !sameBinding),
        alias: this.aliasInput.trim() || dev,
        addedAt: Date.now()
      };

      const devices = uni.getStorageSync("devices") || [];
      // 同账号(host+dev)已存在则更新
      const existIdx = devices.findIndex(x => x.host === host && x.dev === dev);
      if (existIdx >= 0) {
        devices[existIdx] = { ...devices[existIdx], ...device };
      } else {
        devices.push(device);
      }
      uni.setStorageSync("devices", devices);
      uni.setStorageSync("currentDev", device);

      uni.showToast({ title: "绑定成功", icon: "success" });
      setTimeout(() => uni.navigateBack(), 800);
    }
  }
};
</script>

<style scoped>
.page {
  padding: 30rpx;
  padding-bottom: calc(30rpx + env(safe-area-inset-bottom, 0px));
  min-height: 100vh;
  min-height: 100dvh;
  box-sizing: border-box;
  background: #0e1116;
}
.title {
  font-size: 36rpx;
  font-weight: bold;
  text-align: center;
  color: #e9edf3;
  margin-bottom: 8rpx;
}
.tip {
  font-size: 24rpx;
  color: #7c8594;
  text-align: center;
  margin-bottom: 30rpx;
}

.scan-area {
  background: linear-gradient(135deg, #1e3a5f, #15263d);
  border: 2rpx dashed #5b8def;
  border-radius: 16rpx;
  padding: 40rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin-bottom: 20rpx;
}
.scan-icon { font-size: 56rpx; margin-bottom: 12rpx; }
.scan-text { font-size: 26rpx; color: #8bb3ff; }

.divider {
  display: flex; align-items: center; justify-content: center;
  margin: 20rpx 0;
}
.divider-text {
  font-size: 22rpx; color: #555f6e;
  background: #0e1116; padding: 0 16rpx;
}

.input-row {
  margin-bottom: 20rpx;
}
.label {
  font-size: 24rpx; color: #7c8594;
  display: block; margin-bottom: 8rpx;
}
.input {
  background: #1b212c; color: #e9edf3;
  border-radius: 10rpx; padding: 20rpx;
  font-size: 26rpx; border: none;
}

.bind-btn {
  margin-top: 20rpx;
  background: linear-gradient(135deg, #5b8def, #8b6ef7);
  color: #fff; border-radius: 12rpx;
  font-size: 28rpx;
}
.bind-btn[disabled] { opacity: 0.5; }

.help {
  margin-top: 40rpx;
  padding: 20rpx;
  background: #1b212c;
  border-radius: 10rpx;
}
.help-title {
  font-size: 24rpx; color: #8bb3ff; font-weight: bold;
  display: block; margin-bottom: 10rpx;
}
.help-line {
  font-size: 22rpx; color: #a0aabb;
  display: block; word-break: break-all; margin-bottom: 6rpx;
  font-family: monospace;
}
.help-sub {
  font-size: 20rpx; color: #555f6e; display: block; margin-top: 8rpx;
}

.back-btn {
  margin-top: 40rpx;
  background: transparent;
  border: 2rpx solid #3d4656;
  color: #a0aabb;
}
</style>
