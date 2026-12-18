<template>
  <view class="page" :style="themeVars">
    <!-- 主题 -->
    <view class="card">
      <view class="group-title">主题</view>
      <view class="theme-grid">
        <view
          class="theme-item"
          v-for="t in themes"
          :key="t.id"
          :class="{ active: pendingTheme === t.id, applied: currentTheme === t.id }"
          @click="pickTheme(t.id)"
        >
          <view class="theme-preview" :style="{ background: t.vars['--bg-grad'], borderRadius: t.vars['--card-radius'] }">
            <view class="tp-accent" :style="{ background: t.swatches[2] }"></view>
            <view class="theme-check" v-if="currentTheme === t.id">✓</view>
          </view>
          <view class="theme-meta">
            <text class="theme-name">{{ t.name }}</text>
          </view>
        </view>
      </view>
      <view class="apply-btn" :class="{ disabled: pendingTheme === currentTheme }" @click="applyTheme">
        <text class="apply-t">{{ pendingTheme === currentTheme ? '当前已应用' : '应用主题 · ' + pendingName }}</text>
      </view>
    </view>

    <!-- 显示 -->
    <view class="card">
      <view class="group-title">显示</view>
      <view class="row" @click="openBrandEdit">
        <view class="row-text">
          <text class="name">车辆名称</text>
          <text class="desc">{{ brandName }}</text>
        </view>
        <text class="arrow">›</text>
      </view>
      <view class="row" @click="changeCarImage">
        <view class="row-text">
          <text class="name">车辆图片</text>
          <text class="desc">更换首页车辆展示图（16:9 可裁剪）</text>
        </view>
        <text class="arrow">›</text>
      </view>
      <view class="row" @click="resetCarImage">
        <view class="row-text">
          <text class="name">恢复默认图片</text>
          <text class="desc">还原出厂车辆图</text>
        </view>
        <text class="arrow">›</text>
      </view>
    </view>

    <!-- 操作确认 -->
    <view class="card">
      <view class="group-title">操作确认</view>
      <view class="row">
        <view class="row-text">
          <text class="name">锁车</text>
          <text class="desc">点击锁车时弹出二次确认</text>
        </view>
        <switch :checked="confirmActions.lock" :color="accentColor" @change="onConfirmChange('lock', $event)" />
      </view>
      <view class="row">
        <view class="row-text">
          <text class="name">解锁</text>
          <text class="desc">点击解锁时弹出二次确认</text>
        </view>
        <switch :checked="confirmActions.unlock" :color="accentColor" @change="onConfirmChange('unlock', $event)" />
      </view>
      <view class="row">
        <view class="row-text">
          <text class="name">远程启动</text>
          <text class="desc">点击启动/熄火时弹出二次确认</text>
        </view>
        <switch :checked="confirmActions.engine" :color="accentColor" @change="onConfirmChange('engine', $event)" />
      </view>
      <view class="row">
        <view class="row-text">
          <text class="name">蓝牙控车</text>
          <text class="desc">切换蓝牙/4G通道时弹出二次确认</text>
        </view>
        <switch :checked="confirmActions.ble" :color="accentColor" @change="onConfirmChange('ble', $event)" />
      </view>
    </view>

    <!-- 共享 -->
    <view class="card">
      <view class="group-title">共享</view>
      <view class="row">
        <view class="row-text">
          <text class="name">共享给他人使用</text>
          <text class="desc">{{ shareDisabled ? (shareHint || '当前不可共享') : '生成共享绑定码，最多共享 1 人' }}</text>
        </view>
        <switch :checked="shareOn" :color="accentColor" :disabled="shareDisabled" @change="onShareChange" />
      </view>
      <view class="share-panel" v-if="shareOn && shareCode">
        <canvas canvas-id="shareQr" id="shareQr" class="share-qr" :style="{ width: qrSize + 'px', height: qrSize + 'px' }"></canvas>
        <text class="share-warn">最多共享 1 人 · 请勿转发给第二个人</text>
        <text class="share-code">{{ shareCode }}</text>
        <view class="share-btn" @click="copyShareCode"><text class="share-btn-t">复制共享码</text></view>
        <text class="share-note">对方安装 APP 后在「连接信息」页扫码或粘贴此共享码即可绑定。关闭开关会立即清除对方的车端共享绑定与权限（对方在线马上解绑，离线则下次打开自动解绑；车辆离线时会在恢复在线/下次打开首页后自动补发清除）。</text>
      </view>
    </view>

    <!-- 系统 -->
    <view class="card">
      <view class="group-title">系统</view>
      <view class="row" @click="goBindPage">
        <view class="row-text">
          <text class="name">连接信息</text>
          <text class="desc">接入参数</text>
        </view>
        <text class="arrow">›</text>
      </view>
      <view class="row" @click="unbindDevice">
        <view class="row-text">
          <text class="name">解除绑定</text>
          <text class="desc">清除本机绑定，需重新扫码才能使用</text>
        </view>
        <text class="arrow">›</text>
      </view>
      <view class="row" @click="checkUpdate">
        <view class="row-text">
          <text class="name">检查升级</text>
          <text class="desc">重启模块并联网检查固件更新（点击才检查）</text>
        </view>
        <text class="arrow">›</text>
      </view>
      <view class="row" @click="resetModule">
        <view class="row-text">
          <text class="name">模块重置</text>
          <text class="desc">远程重启车载模块，恢复连接</text>
        </view>
        <text class="arrow">›</text>
      </view>
    </view>

    <!-- 车辆名称编辑弹窗 -->
    <view class="brand-mask" v-if="brandEditing" @click="brandEditing = false">
      <view class="brand-dlg" @click.stop>
        <text class="brand-title">车辆名称</text>
        <input class="brand-input" v-model="brandInput" maxlength="14" placeholder="标致 408" placeholder-class="brand-ph" />
        <view class="brand-btns">
          <view class="brand-btn" @click="brandEditing = false"><text class="brand-btn-t">取消</text></view>
          <view class="brand-btn ok" @click="saveBrand"><text class="brand-btn-t">保存</text></view>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
// 2026-12-17: 设置页不在首页(首页已断开 MQTT 省额度), 重启类指令用"临时连接→读在线→下发→立即断开"
import { sendCmdTemp, mqttDisconnect, clearBindingStorage, genOwnerToken } from "@/utils/cloud.js";
import qrcode from "@/utils/qrcode.js";
// 主题: 6 套配色, 通过 CSS 变量注入根节点, 与首页共用 storage("appTheme")
import { THEMES, getTheme, themeStyle, themeAccent, applyNavTheme } from "@/utils/theme.js";

export default {
  data() {
    return {
      themes: THEMES,
      currentTheme: "obsidian",
      // 选中但未应用的主题; 点"应用主题"后才写入 storage 并生效
      pendingTheme: "obsidian",
      themeVars: themeStyle("obsidian"),
      accentColor: themeAccent("obsidian"),
      // 二次确认开关(与首页共用 storage "confirmActions"; 默认全不勾选 = 直接执行)
      confirmActions: { lock: false, unlock: false, engine: false, ble: false },
      // 车辆名称(首页左上角, storage "brandName")
      brandName: "标致 408",
      brandEditing: false,
      brandInput: "",
      // 共享给他人使用(最多 1 个共享名额)
      shareOn: false,
      shareDisabled: false,
      shareHint: "",
      shareCode: "",
      qrSize: 210
    };
  },
  computed: {
    pendingName() {
      return getTheme(this.pendingTheme).name;
    }
  },
  onShow() {
    // 应用已保存主题
    const themeId = uni.getStorageSync("appTheme") || "obsidian";
    this.currentTheme = themeId;
    this.pendingTheme = themeId;
    this.themeVars = themeStyle(themeId);
    this.accentColor = themeAccent(themeId);
    applyNavTheme(themeId);
    const saved = uni.getStorageSync("confirmActions") || {};
    this.confirmActions = {
      lock: !!saved.lock,
      unlock: !!saved.unlock,
      engine: !!saved.engine,
      ble: !!saved.ble
    };
    this.brandName = uni.getStorageSync("brandName") || "标致 408";
    this.initShare();
  },
  methods: {
    // 共享: 主绑定码里带 shareUser/sharePass(EMQX 上每台车仅 1 个共享账号 appXXs);
    // 共享手机扫到的码不含这两个字段(isShare=true), 不能再二次共享
    getShareState() {
      const d = uni.getStorageSync("currentDev");
      if (!d || !d.host || !d.dev) return { can: false, hint: "未绑定设备" };
      if (d.isShare) return { can: false, hint: "当前为共享绑定，不能再共享" };
      if (!d.shareUser || !d.sharePass) return { can: false, hint: "请重新扫码绑定主绑定码（新码含共享授权）" };
      return { can: true, d };
    },
    initShare() {
      const st = this.getShareState();
      this.shareDisabled = !st.can;
      this.shareHint = st.hint || "";
      if (!st.can) {
        this.shareOn = false;
        this.shareCode = "";
        return;
      }
      const on = !!uni.getStorageSync("shareOn") && uni.getStorageSync("shareOnDev") === st.d.dev;
      this.shareOn = on;
      if (on) this.buildShare(st.d);
    },
    buildShare(d) {
      this.shareCode = JSON.stringify({
        v: 2, h: d.host, p: d.port || 8084,
        d: d.dev, a: d.shareUser, k: d.sharePass, b: d.bleKey || ""
      });
      this.qrSize = Math.floor(uni.upx2px(420));
      this.$nextTick(() => {
        setTimeout(() => this.drawShareQr(), 80);
      });
    },
    onShareChange(e) {
      const on = !!(e.detail && e.detail.value);
      if (!on) {
        this.shareOn = false;
        this.shareCode = "";
        uni.setStorageSync("shareOn", false);
        uni.removeStorageSync("shareOnDev");
        this.revokeShareNow();
        return;
      }
      const st = this.getShareState();
      if (!st.can) {
        this.shareOn = false;
        return uni.showToast({ title: st.hint, icon: "none" });
      }
      this.shareOn = true;
      uni.setStorageSync("shareOn", true);
      uni.setStorageSync("shareOnDev", st.d.dev);
      // 明确重新开启共享: 取消之前待执行的“清除共享归属”, 避免新共享手机刚绑定就被旧任务清掉
      if (st.d.shareRevokePending) {
        st.d.shareRevokePending = false;
        this.clearShareRevokeFlag(st.d.host, st.d.dev);
      }
      this.buildShare(st.d);
    },
    clearShareRevokeFlag(host, dev) {
      const cd = uni.getStorageSync("currentDev") || {};
      if (cd.dev === dev && cd.host === host && cd.shareRevokePending) {
        cd.shareRevokePending = false;
        uni.setStorageSync("currentDev", cd);
      }
      const devices = uni.getStorageSync("devices") || [];
      if (Array.isArray(devices)) {
        const i = devices.findIndex(x => x && x.host === host && x.dev === dev);
        if (i >= 0) {
          devices[i] = { ...devices[i], shareRevokePending: false };
          uni.setStorageSync("devices", devices);
        }
      }
    },
    // 关闭共享: 记录待清除标记并立即用主账号临时连接向车端发 owner_claim(role=share, 随机令牌),
    // 覆盖设备 owner_share → 旧共享手机无法再控车且下次收到状态/打开 APP 自动解绑;
    // 车辆离线/发送未确认时保留 shareRevokePending, 返回首页联网后由 index.vue 自动补发直到 ack 200
    revokeShareNow() {
      const d0 = uni.getStorageSync("currentDev") || {};
      if (!d0.dev || d0.isShare) return;
      d0.shareRevokePending = true;
      uni.setStorageSync("currentDev", d0);
      uni.showLoading({ title: "正在关闭共享…", mask: true });
      sendCmdTemp(
        Object.assign({}, d0, { claimPending: false }),
        { owner_claim: true, role: "share", owner: genOwnerToken() }
      ).then((r) => {
        uni.hideLoading();
        if (r && r.ok && r.code === 200) {
          this.clearShareRevokeFlag(d0.host, d0.dev);
          uni.showToast({ title: "已关闭共享，对方已解除绑定", icon: "none", duration: 2200 });
        } else {
          uni.showToast({ title: "已关闭；车辆上线后将自动解除共享", icon: "none", duration: 2200 });
        }
      }).catch(() => {
        uni.hideLoading();
        uni.showToast({ title: "已关闭；稍后返回首页自动解除共享", icon: "none", duration: 2200 });
      });
    },
    drawShareQr() {
      if (!this.shareCode) return;
      try {
        const qr = qrcode(0, "M");
        qr.addData(this.shareCode);
        qr.make();
        const n = qr.getModuleCount();
        const size = this.qrSize;
        const margin = 2;
        const cell = size / (n + margin * 2);
        const ctx = uni.createCanvasContext("shareQr", this);
        ctx.setFillStyle("#ffffff");
        ctx.fillRect(0, 0, size, size);
        ctx.setFillStyle("#000000");
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect((c + margin) * cell, (r + margin) * cell, Math.ceil(cell), Math.ceil(cell));
            }
          }
        }
        ctx.draw();
      } catch (err) {
        console.warn("[share] qr draw fail", err);
      }
    },
    copyShareCode() {
      if (!this.shareCode) return;
      uni.setClipboardData({
        data: this.shareCode,
        success: () => uni.showToast({ title: "共享码已复制", icon: "none" }),
        fail: () => uni.showToast({ title: "复制失败", icon: "none" })
      });
    },
    // 点卡片立即预览该主题配色(不落库), 点"应用主题"后保存
    pickTheme(id) {
      if (!id) return;
      this.pendingTheme = id;
      this.themeVars = themeStyle(id);
      this.accentColor = themeAccent(id);
      applyNavTheme(id);
    },
    // 应用主题: 立即应用 + 持久化, 首页 onShow 时读取生效
    applyTheme() {
      const id = this.pendingTheme;
      if (!id || id === this.currentTheme) {
        return uni.showToast({ title: "当前已是该主题", icon: "none" });
      }
      this.currentTheme = id;
      this.themeVars = themeStyle(id);
      this.accentColor = themeAccent(id);
      applyNavTheme(id);
      uni.setStorageSync("appTheme", id);
      uni.showToast({ title: "已应用 · " + getTheme(id).name, icon: "none" });
    },
    // 车辆名称: 打开编辑弹窗, 保存到 storage(首页 onShow 读取)
    openBrandEdit() {
      this.brandInput = this.brandName;
      this.brandEditing = true;
    },
    saveBrand() {
      const v = String(this.brandInput || "").trim();
      if (!v) {
        return uni.showToast({ title: "名称不能为空", icon: "none" });
      }
      this.brandName = v;
      uni.setStorageSync("brandName", v);
      this.brandEditing = false;
      uni.showToast({ title: "已保存", icon: "none" });
    },
    onConfirmChange(key, e) {
      this.confirmActions[key] = !!(e.detail && e.detail.value);
      uni.setStorageSync("confirmActions", { ...this.confirmActions });
    },
    goBindPage() {
      uni.navigateTo({ url: "/pages/device-bind/device-bind" });
    },
    // 解除本机绑定: 清 currentDev/devices/共享开关/蓝牙缓存, 返回首页后顶部显示“未绑定 · 点击扫码绑定”
    unbindDevice() {
      const d = uni.getStorageSync("currentDev");
      if (!d || !d.dev) return uni.showToast({ title: "当前未绑定设备", icon: "none" });
      uni.showModal({
        title: "解除绑定",
        content: d.isShare
          ? "确认解除共享绑定？解除后本机将无法控制该车辆，需重新扫共享码绑定。"
          : "确认解除绑定？解除后本机将无法控制该车辆，需重新扫码绑定。",
        success: (res) => {
          if (!res.confirm) return;
          try { mqttDisconnect(); } catch (e) {}
          clearBindingStorage();
          uni.showToast({ title: "已解除绑定", icon: "success" });
          setTimeout(() => uni.navigateBack(), 600);
        }
      });
    },
    // 更换车辆图片: 选择本地图 → App端原生裁剪成 Hero 块区比例(750x660)
    // → 复制到持久目录(App端避免临时路径重启失效) → storage 存路径, 首页 onShow 读取显示
    changeCarImage() {
      uni.chooseImage({
        count: 1,
        sizeType: ["compressed"],
        // App 端原生裁剪(HBuilderX 3.6.12+ 支持); 比例对齐首页 Hero 块区(约 706×620rpx),
        // 首页以 aspectFill 铺满整块作背景, 裁剪比例一致可避免两侧被裁掉
        crop: { quality: 90, width: 750, height: 660, resize: true },
        success: (res) => {
          const tempPath = res.tempFilePaths && res.tempFilePaths[0];
          if (!tempPath) return;
          const save = (path, note) => {
            uni.setStorageSync("carImagePath", path);
            uni.showToast({ title: note || "已更换车辆图片", icon: "success" });
          };
          if (uni.saveFile) {
            uni.saveFile({
              tempFilePath: tempPath,
              success: (s) => save(s.savedFilePath),
              fail: () => save(tempPath, "已更换（临时）")
            });
          } else {
            save(tempPath);
          }
        }
      });
    },
    // 恢复默认图片: 清除本地图片路径, 首页回退到出厂车图(紫调贴纸插图, 透明底)
    resetCarImage() {
      uni.showModal({
        title: "提示",
        content: "确认恢复默认车辆图片？",
        success: (res) => {
          if (res.confirm) {
            uni.removeStorageSync("carImagePath");
            uni.showToast({ title: "已恢复默认" });
          }
        }
      });
    },
    // 检查升级: 固件只在"APP 主动下发 reboot"时才检测 FOTA(main.lua 读 /ota_pending.flag 才查),
    //   常电不重启、断网自愈重启都不查 → 这里给一个显式入口, 否则永远不知道有没有新固件
    checkUpdate() {
      const params = uni.getStorageSync("currentDev");
      if (!params || !params.host || !params.dev || !params.appUser || !params.ownerToken) {
        return uni.showToast({ title: "未绑定设备", icon: "none" });
      }
      if (params.claimPending) {
        return uni.showToast({ title: "绑定校验中，请稍后", icon: "none" });
      }
      uni.showModal({
        title: "检查升级",
        content: "模块将重启并联网检查固件更新。有新版本会自动下载安装，约 1~3 分钟，期间无法远程控车。",
        success: (res) => {
          if (!res.confirm) return;
          uni.showLoading({ title: "连接中…", mask: true });
          sendCmdTemp(params, { reboot: true }).then((r) => {
            uni.hideLoading();
            if (!r || !r.authOk) return uni.showToast({ title: "账号校验失败", icon: "none" });
            if (!r.online) return uni.showToast({ title: "设备离线，指令未发送", icon: "none" });
            if (!r.ok) return uni.showToast({ title: r.code === 403 ? "绑定已失效，请重新扫码" : "指令发送失败", icon: "none" });
            uni.showToast({ title: "已下发，重启后自动检查", icon: "none" });
          }).catch(() => { uni.hideLoading(); uni.showToast({ title: "连接失败", icon: "none" }); });
        }
      });
    },
    resetModule() {
      const params = uni.getStorageSync("currentDev");
      if (!params || !params.host || !params.dev || !params.appUser || !params.ownerToken) {
        return uni.showToast({ title: "未绑定设备", icon: "none" });
      }
      if (params.claimPending) {
        return uni.showToast({ title: "绑定校验中，请稍后", icon: "none" });
      }
      uni.showModal({
        title: "提示",
        content: "确认远程重启模块？（模块将重新连接网络，约30秒恢复）",
        success: (res) => {
          if (!res.confirm) return;
          uni.showLoading({ title: "连接中…", mask: true });
          // 直连 MQTT 的 cmd 不 retain + 设备 clean session, 离线发布不会被缓存补发; 仍先读 retained online 确认在线
          sendCmdTemp(params, { reboot: true }).then((r) => {
            uni.hideLoading();
            if (!r || !r.authOk) return uni.showToast({ title: "账号校验失败", icon: "none" });
            if (!r.online) return uni.showToast({ title: "设备离线，指令未发送", icon: "none" });
            if (!r.ok) return uni.showToast({ title: r.code === 403 ? "绑定已失效，请重新扫码" : "指令发送失败", icon: "none" });
            uni.showToast({ title: "重启指令已下发" });
          }).catch(() => { uni.hideLoading(); uni.showToast({ title: "连接失败", icon: "none" }); });
        }
      });
    }
  }
};
</script>

<style scoped>
.page {
  padding: 24rpx;
  padding-bottom: calc(24rpx + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
  min-height: 100vh;
  min-height: 100dvh;
  background: var(--bg-grad);
  font-family: var(--font-family, -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif);
}
.card {
  background: var(--glass-grad, var(--card));
  border: var(--sticker-line, 1rpx solid var(--card-line));
  border-radius: var(--card-radius, 16rpx);
  padding: 8rpx 24rpx 24rpx;
  margin-bottom: 22rpx;
  box-shadow: var(--card-shadow, 0 10rpx 26rpx rgba(0, 0, 0, 0.18));
}
.group-title {
  font-size: 24rpx;
  color: var(--text-muted, #7c8594);
  padding: 20rpx 0 8rpx;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 24rpx 0;
  border-bottom: 1rpx solid var(--card-line);
}
.row:last-child {
  border-bottom: none;
}
.row:active {
  background: var(--glass, rgba(255, 255, 255, 0.06));
}
.row-text {
  flex: 1;
  min-width: 0;
  padding-right: 16rpx;
  display: flex;
  flex-direction: column;
}
.name {
  font-size: 30rpx;
  color: var(--text, #e9edf3);
  word-break: break-word;
}
.desc {
  font-size: 22rpx;
  color: var(--text-muted, #7c8594);
  margin-top: 4rpx;
  word-break: break-word;
}
.arrow {
  color: var(--accent);
  font-size: 34rpx;
  line-height: 1;
}

/* ============ 主题选择 ============ */
.theme-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
  padding: 8rpx 0 4rpx;
}
.theme-item {
  width: calc((100% - 36rpx) / 4);
  min-width: 0;
  box-sizing: border-box;
  padding: 8rpx;
  border-radius: var(--btn-radius-sm, 14rpx);
  background: var(--glass, rgba(255, 255, 255, 0.05));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.08));
  transition: all 0.18s ease;
}
.theme-item.active {
  border-color: rgba(var(--accent-rgb), 0.7);
  background: rgba(var(--accent-rgb), 0.1);
  box-shadow: 0 0 16rpx rgba(var(--accent-rgb), 0.18);
}
.theme-preview {
  position: relative;
  width: 100%;
  height: 62rpx;
  border-radius: var(--btn-radius-sm, 14rpx);
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.1));
  box-sizing: border-box;
  overflow: hidden;
  transition: all 0.18s ease;
}
.tp-accent {
  position: absolute;
  left: 10rpx;
  bottom: 8rpx;
  width: 28rpx;
  height: 6rpx;
  border-radius: 3rpx;
  box-shadow: 0 0 8rpx rgba(0, 0, 0, 0.35);
}
.theme-check {
  position: absolute;
  top: 5rpx;
  right: 5rpx;
  width: 24rpx;
  height: 24rpx;
  line-height: 24rpx;
  text-align: center;
  border-radius: 50%;
  font-size: 16rpx;
  color: var(--on-accent, #ffffff);
  background: var(--accent);
  box-shadow: 0 0 10rpx rgba(var(--accent-rgb), 0.45);
}
.theme-meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2rpx;
  padding: 8rpx 0 0;
}
.theme-name {
  font-size: 20rpx;
  font-weight: 500;
  color: var(--text, #e9edf3);
}
.theme-item.active .theme-name {
  color: var(--accent);
}
.theme-desc {
  font-size: 15rpx;
  color: var(--text-muted, #7c8594);
}

/* 应用主题按钮 */
.apply-btn {
  margin-top: 20rpx;
  height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--pill-radius, 22rpx);
  background: var(--accent-grad, var(--accent));
  box-shadow: 0 8rpx 22rpx rgba(var(--accent-rgb), 0.22);
  transition: all 0.18s ease;
}
.apply-btn:active {
  transform: scale(0.98);
}
.apply-btn.disabled {
  background: var(--glass-weak, rgba(255, 255, 255, 0.05));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.08));
  box-shadow: none;
}
.apply-t {
  font-size: 28rpx;
  font-weight: 600;
  color: var(--on-accent, #ffffff);
}
.apply-btn.disabled .apply-t {
  color: var(--text-muted, #7c8594);
}

/* ============ 车辆名称编辑弹窗 ============ */
.brand-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 99;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.5);
}
.brand-dlg {
  width: 560rpx;
  box-sizing: border-box;
  padding: 30rpx 28rpx 24rpx;
  border-radius: var(--card-radius, 24rpx);
  background: var(--card, #1b212c);
  border: 1rpx solid var(--card-line, rgba(255, 255, 255, 0.08));
  box-shadow: 0 20rpx 60rpx rgba(0, 0, 0, 0.4);
}
.brand-title {
  font-size: 28rpx;
  font-weight: 600;
  color: var(--text, #e9edf3);
}
.brand-input {
  margin-top: 20rpx;
  height: 82rpx;
  padding: 0 20rpx;
  border-radius: var(--btn-radius-sm, 14rpx);
  background: var(--glass, rgba(255, 255, 255, 0.06));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.1));
  color: var(--text, #e9edf3);
  font-size: 28rpx;
}
.brand-ph {
  color: var(--text-dim, rgba(233, 237, 243, 0.4));
}
.brand-btns {
  display: flex;
  gap: 16rpx;
  margin-top: 24rpx;
}
.brand-btn {
  flex: 1;
  height: 76rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--pill-radius, 999rpx);
  background: var(--glass, rgba(255, 255, 255, 0.06));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.1));
}
.brand-btn.ok {
  background: var(--accent-grad, var(--accent));
  border-color: transparent;
}
.brand-btn-t {
  font-size: 26rpx;
  font-weight: 600;
  color: var(--text, #e9edf3);
}
.brand-btn.ok .brand-btn-t {
  color: var(--on-accent, #ffffff);
}

/* ============ 共享给他人使用 ============ */
.share-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 18rpx 0 8rpx;
  border-top: 1rpx solid var(--card-line);
}
.share-qr {
  background: #ffffff;
  border-radius: 12rpx;
}
.share-warn {
  margin-top: 14rpx;
  font-size: 24rpx;
  font-weight: 600;
  color: var(--warn, #ff9f43);
}
.share-code {
  margin-top: 12rpx;
  width: 100%;
  box-sizing: border-box;
  padding: 16rpx;
  border-radius: 12rpx;
  background: var(--glass, rgba(255, 255, 255, 0.06));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.1));
  font-size: 20rpx;
  color: var(--text-muted, #7c8594);
  word-break: break-all;
  line-height: 1.5;
}
.share-btn {
  margin-top: 16rpx;
  width: 100%;
  height: 76rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--pill-radius, 999rpx);
  background: var(--accent-grad, var(--accent));
}
.share-btn-t {
  font-size: 26rpx;
  font-weight: 600;
  color: var(--on-accent, #ffffff);
}
.share-note {
  margin-top: 14rpx;
  font-size: 20rpx;
  color: var(--text-muted, #7c8594);
  line-height: 1.6;
}
</style>
