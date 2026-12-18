<template>
  <view class="container">
    <!-- 当前状态 -->
    <view class="status-card">
      <view class="status-title">蓝牙控车状态</view>
      <view class="status-line">
        <view class="dot" :class="{ on: blePaired }"></view>
        <text>{{ bleConnected ? (blePaired ? "已配对" : "已连接·待配对") : "未连接" }}</text>
      </view>
      <view class="hint" v-if="bleDeviceId">MAC: {{ bleDeviceId }}</view>
      <view class="hint">蓝牙是保底通道: 首页解锁/锁车/启动走蓝牙（空调走4G）；蓝牙未连接时提示不降级，关蓝牙控车则全部走4G</view>
    </view>

    <!-- 搜索 -->
    <view class="card">
      <button class="btn primary" @click="startSearch">搜索设备</button>
      <view class="dev-list" v-if="bleDeviceList.length">
        <view class="dev-item" v-for="d in bleDeviceList" :key="d.deviceId" @click="connectBleDevice(d)">
          <view class="dev-name">{{ d.name || "（未命名设备）" }}</view>
          <view class="dev-mac">{{ d.deviceId }}</view>
        </view>
      </view>
      <view class="dev-list" v-else-if="searching">
        <view class="dev-item muted">正在扫描附近蓝牙设备...</view>
      </view>
    </view>

    <!-- 操作 -->
    <view class="card">
      <view class="op-title">操作</view>
      <view class="op-row" @click="resetBlePair">
        <text class="op-name">解除蓝牙配对</text>
        <text class="op-desc">清令牌，需重新配对</text>
      </view>
      <view class="op-row" @click="disconnectBle">
        <text class="op-name danger">断开蓝牙</text>
        <text class="op-desc">断开当前连接</text>
      </view>
    </view>
  </view>
</template>

<script>
import { ensureBlePermissions } from "@/utils/ble-perm.js";
// BLE 配对密钥: 每车独立随机, 绑定二维码 b 字段 → currentDev.bleKey(旧数据无 bleKey 时才退回派生值)
function deriveBleKey(dev) {
  const s = String(dev || "") + "|P408BLE";
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) + s.charCodeAt(i)) >>> 0;
  return "p" + h.toString(16).padStart(8, "0");
}
function getBleKey() {
  const d = uni.getStorageSync("currentDev") || {};
  if (d.bleKey) return String(d.bleKey);
  return deriveBleKey(d.dev || "");
}

export default {
  data() {
    return {
      bleConnected: false,
      blePaired: false,
      bleDeviceId: "",
      bleDeviceList: [],
      searching: false,
      bleServiceId: "",
      bleWriteCharId: "",
      bleNotifyBound: false,
      bleAuthTimer: null,
      bleTextBuf: "",
      searchRetryTimer: null,      // 搜索失败/无结果后的自动重试定时器
      bleDeviceFoundBound: false   // 设备发现监听是否已注册(防多次搜索叠加注册)
    };
  },
  async onLoad() {
    const permOk = await ensureBlePermissions();
    if (!permOk) {
      uni.showToast({ title: "请允许蓝牙/附近设备权限", icon: "none" });
    }
    // 先检测当前是否已连接(跨页返回时连接仍在APP进程, 只是页面状态未同步, 导致显示未连接)
    // 优先匹配上次保存的设备, 避免误认系统蓝牙连接的其他设备(耳机等)
    const savedId = uni.getStorageSync("bleAutoDeviceId");
    uni.getConnectedBluetoothDevices({
      success: (res) => {
        const devs = (res && res.devices) || [];
        console.log('[BLE] 已连接设备:', JSON.stringify(devs));
        // 只认上次配对成功的设备, 不能退化成 devs[0](可能是耳机等其它已连 BLE 设备)
        const target = savedId ? devs.find(d => d.deviceId === savedId) : null;
        if (target) {
          // 已连接: 恢复状态, 走服务发现+配对确认(有token会直接OK:AUTH)
          this.bleConnected = true;
          this.bleDeviceId = target.deviceId;
          uni.setStorageSync("bleAuto", true);
          uni.setStorageSync("bleAutoDeviceId", target.deviceId);
          this.getBleServices(target.deviceId);
        } else {
          // 未连接: 优先直接连上次MAC(国产ROM过滤bonded设备的App扫描, 直接连绕开扫描);
          // 直接连失败才走搜索(首次配对/换设备场景)
          uni.openBluetoothAdapter({
            success: () => {
              if (savedId) {
                uni.createBLEConnection({
                  deviceId: savedId,
                  success: () => {
                    this.bleConnected = true;
                    this.bleDeviceId = savedId;
                    uni.setStorageSync("bleAuto", true);
                    uni.setStorageSync("bleAutoDeviceId", savedId);
                    this.getBleServices(savedId);
                  },
                  fail: () => {
                    console.log("[BLE] 直连MAC失败, 3s后重试(系统连接残留需释放)");
                    this.directConnectRetry(savedId, 0);
                  }
                });
              } else {
                this.startSearch();
              }
            },
            fail: () => { this.startSearch(); }
          });
        }
      },
      fail: () => {
        uni.openBluetoothAdapter({
          success: () => { this.startSearch(); },
          fail: () => { this.startSearch(); }
        });
      }
    });
  },
  onHide() {
    clearTimeout(this.bleAuthTimer);
    clearTimeout(this.searchRetryTimer);
  },
  onUnload() {
    clearTimeout(this.bleAuthTimer);
    clearTimeout(this.searchRetryTimer);
    // 返回首页时保持连接不断开: 首页 onShow 会通过 getConnectedBluetoothDevices 认回连接;
    // 断开连接会导致模块立即停止广播(已连接外设不广播), 再进管理页就搜不到, 只能靠"断开蓝牙"按钮主动断开
  },
  methods: {
    // ---------- 搜索/连接 ----------
    // 直接连上次MAC(绕开国产ROM对bonded设备的App扫描过滤), 失败重试多次(系统连接残留释放)
    directConnectRetry(savedId, attempt) {
      const that = this;
      uni.createBLEConnection({
        deviceId: savedId,
        success: () => {
          that.bleConnected = true;
          that.bleDeviceId = savedId;
          uni.setStorageSync("bleAuto", true);
          uni.setStorageSync("bleAutoDeviceId", savedId);
          that.getBleServices(savedId);
        },
        fail: () => {
          if (attempt < 2) {
            setTimeout(() => that.directConnectRetry(savedId, attempt + 1), 5000);
          } else {
            console.log("[BLE] 直连MAC多次失败, 走搜索");
            that.startSearch();
          }
        }
      });
    },
    startSearch() {
      ensureBlePermissions().then((ok) => {
        if (!ok) {
          uni.showToast({ title: "请允许蓝牙/附近设备权限", icon: "none" });
          return;
        }
        this.doStartSearch();
      });
    },
    doStartSearch() {
      this.bleDeviceList = [];
      this.searching = true;
      clearTimeout(this.searchRetryTimer);
      const that = this;
      // 若当前连着模块: 先断开让模块恢复广播(已连接外设不广播, 不先断开必然搜不到)
      // 手动点"搜索/刷新"即明确要重搜, 先断开合理; 断开后等800ms再扫描(广播恢复延迟)
      const beginScan = () => {
        this.doScanWithAdapter();
      };
      if (this.bleConnected && this.bleDeviceId) {
        console.log('[BLE] 搜索前断开当前连接, 等模块恢复广播');
        uni.closeBLEConnection({
          deviceId: this.bleDeviceId,
          complete: () => {
            this.bleConnected = false;
            this.blePaired = false;
            setTimeout(beginScan, 800);
          }
        });
      } else {
        beginScan();
      }
    },
    doScanWithAdapter() {
      const that = this;
      const doScan = () => {
        console.log('[BLE] 开始扫描 startBluetoothDevicesDiscovery');
        // 先停旧扫描再开新扫描(杀App重开/多次搜索时残留扫描会导致新discovery无结果)
        uni.stopBluetoothDevicesDiscovery();
        uni.startBluetoothDevicesDiscovery({
          allowDuplicatesKey: true,
          success: () => {
            console.log('[BLE] 扫描已启动, 注册设备监听');
            // 注册监听(uni-app APP端 onBluetoothDeviceFound 为全局回调, 仅注册一次防叠加;
            // 部分基座无 offBluetoothDeviceFound, 用标志位防重复注册)
            if (!that.bleDeviceFoundBound) {
              that.bleDeviceFoundBound = true;
            uni.onBluetoothDeviceFound((res) => {
              res.devices.forEach((device) => {
                if (!device.name && !device.deviceId) return;
                const found = that.bleDeviceList.find(item => item.deviceId === device.deviceId);
                if (!found) {
                  that.bleDeviceList.push(device);
                  console.log('[BLE] 发现设备:', device.name || '(无名称)', device.deviceId, 'rssi=' + (device.RSSI != null ? device.RSSI : '?'));
                }
              });
            });
            }
            // 15s后自动停扫描; 一轮没发现任何设备且未连接 → 8s后自动重搜(模块广播恢复需要时间)
            setTimeout(() => {
              uni.stopBluetoothDevicesDiscovery();
              that.searching = false;
              if (!that.bleConnected && !that.bleDeviceList.length) {
                clearTimeout(that.searchRetryTimer);
                that.searchRetryTimer = setTimeout(() => {
                  const sid = uni.getStorageSync("bleAutoDeviceId");
                  if (sid) {
                    // 系统能看到但App扫不到(bonded过滤): 直接连优先
                    console.log('[BLE] 未发现设备, 直连重试');
                    that.directConnectRetry(sid, 0);
                  } else {
                    console.log('[BLE] 未发现设备, 自动重搜');
                    that.startSearch();
                  }
                }, 8000);
              }
            }, 15000);
          },
          fail: (err) => {
            console.error('[BLE] 扫描启动失败', JSON.stringify(err));
            that.searching = false;
            // 不弹toast打扰: 8s后自动重试
            clearTimeout(that.searchRetryTimer);
            that.searchRetryTimer = setTimeout(() => { that.startSearch(); }, 8000);
          }
        });
      };
      // open适配器后扫描; 部分平台已开启时重复open会报fail, 故fail也尝试扫描, 由扫描自身失败兜底提示
      console.log('[BLE] openBluetoothAdapter');
      uni.getBluetoothAdapterState({
        success: (res) => console.log('[BLE] 适配器状态:', JSON.stringify(res)),
        fail: (err) => console.error('[BLE] 适配器状态查询失败', JSON.stringify(err))
      });
      uni.openBluetoothAdapter({
        success: () => { console.log('[BLE] open 成功'); doScan(); },
        fail: (err) => { console.error('[BLE] open 失败(仍尝试扫描)', JSON.stringify(err)); doScan(); }
      });
    },
    connectBleDevice(device) {
      const that = this;
      uni.showLoading({ title: "连接中..." });
      uni.createBLEConnection({
        deviceId: device.deviceId,
        success() {
          that.bleConnected = true;
          that.bleDeviceId = device.deviceId;
          uni.stopBluetoothDevicesDiscovery();
          that.searching = false;
          // 记住设备: 首页自动重连用
          uni.setStorageSync("bleAuto", true);
          uni.setStorageSync("bleAutoDeviceId", device.deviceId);
          uni.hideLoading();
          uni.showToast({ title: "已连接" });
          that.getBleServices(device.deviceId);
        },
        fail(err) {
          uni.hideLoading();
          uni.showToast({ title: "连接失败", icon: "none" });
          console.error("连接失败", err);
        }
      });
    },
    getBleServices(deviceId) {
      uni.getBLEDeviceServices({
        deviceId,
        success: (res) => {
          let found = false;
          res.services.forEach((svc) => {
            if (found) return;
            uni.getBLEDeviceCharacteristics({
              deviceId,
              serviceId: svc.uuid,
              success: (res2) => {
                const writeCh = res2.characteristics.find((ch) => {
                  const p = ch.properties || {};
                  return p.write || p.writeNoResponse;
                });
                const notifyCh = res2.characteristics.find((ch) => {
                  const p = ch.properties || {};
                  return p.notify || p.indicate;
                });
                if (writeCh && !found) {
                  found = true;
                  this.bleServiceId = svc.uuid;
                  this.bleWriteCharId = writeCh.uuid;
                  if (notifyCh) {
                    uni.notifyBLECharacteristicValueChange({
                      deviceId,
                      serviceId: svc.uuid,
                      characteristicId: notifyCh.uuid,
                      state: true,
                      success: () => {
                        if (!this.bleNotifyBound) {
                          this.bleNotifyBound = true;
                          uni.onBLECharacteristicValueChange((res3) => {
                            // 用当前连接的 deviceId 过滤(不能捕获首次连接的 deviceId, 否则换车后收不到回传)
                            if (res3.deviceId === this.bleDeviceId) this.handleBleData(res3.value);
                          });
                        }
                      },
                      fail: (err) => console.error("开启notify失败", err)
                    });
                  }
                  this.sendBleAuth();
                }
              },
              fail: (err) => console.error("获取特征失败", err)
            });
          });
          setTimeout(() => {
            if (!found) uni.showToast({ title: "未找到控制服务", icon: "none" });
          }, 3000);
        },
        fail: (err) => console.error("获取服务失败", err)
      });
    },
    // ---------- 配对 ----------
    sendBleAuth(retries = 0) {
      const token = uni.getStorageSync("bleToken");
      const key = token || getBleKey();
      if (retries === 0) {
        setTimeout(() => this.sendBleCmd("auth " + key), 1500);
      } else {
        this.sendBleCmd("auth " + key);
      }
      clearTimeout(this.bleAuthTimer);
      this.bleAuthTimer = setTimeout(() => {
        if (!this.blePaired && retries < 3) {
          console.log("BLE auth未确认, 重试", retries + 1);
          this.sendBleAuth(retries + 1);
        }
      }, 3000);
    },
    handleBleData(arrayBuffer) {
      const bytes = new Uint8Array(arrayBuffer);
      let text = "";
      for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
      this.handleBleText(text);
    },
    handleBleText(text) {
      this.bleTextBuf = (this.bleTextBuf || "") + text;
      let idx;
      while ((idx = this.bleTextBuf.indexOf("\n")) >= 0) {
        const line = this.bleTextBuf.slice(0, idx).trim();
        this.bleTextBuf = this.bleTextBuf.slice(idx + 1);
        if (!line) continue;
        console.log("BLE recv:", line);
        if (line.indexOf("OK:PAIRED ") === 0) {
          const token = line.slice(10).trim();
          if (token) uni.setStorageSync("bleToken", token);
          this.blePaired = true;
          clearTimeout(this.bleAuthTimer);
        } else if (line === "OK:AUTH") {
          this.blePaired = true;
          clearTimeout(this.bleAuthTimer);
        } else if (line === "ERR:AUTH_LOCK") {
          this.blePaired = false;
          clearTimeout(this.bleAuthTimer);
          uni.showToast({ title: "尝试次数过多，请 60 秒后重试", icon: "none" });
        } else if (line === "ERR:AUTH") {
          const hadToken = !!uni.getStorageSync("bleToken");
          uni.removeStorageSync("bleToken");
          this.blePaired = false;
          if (hadToken) {
            this.sendBleCmd("auth " + getBleKey());
            uni.showToast({ title: "令牌失效，正在重新配对", icon: "none" });
          } else {
            uni.showToast({ title: "蓝牙配对失败", icon: "none" });
          }
        } else if (line === "ERR:NOT_PAIRED") {
          this.blePaired = false;
          this.sendBleAuth();
          uni.showToast({ title: "蓝牙未配对，正在重新配对", icon: "none" });
        } else if (line === "OK:UNPAIRED") {
          uni.removeStorageSync("bleToken");
          this.blePaired = false;
          uni.showToast({ title: "已解除配对" });
        }
      }
    },
    // ---------- 其他操作 ----------
    resetBlePair() {
      if (this.sendBleCmd("unpair")) {
        // 不乐观删令牌: 无响应写可能丢包, 等设备回 OK:UNPAIRED 再清(见 handleBleText)
        uni.showToast({ title: "已发送，等待设备确认", icon: "none" });
      } else {
        uni.showToast({ title: "请先连接蓝牙", icon: "none" });
      }
    },
    disconnectBle() {
      if (this.bleDeviceId) {
        uni.closeBLEConnection({ deviceId: this.bleDeviceId });
      }
      uni.closeBluetoothAdapter();
      this.bleConnected = false;
      this.bleDeviceId = "";
      this.bleServiceId = "";
      this.bleWriteCharId = "";
      // ⚠️ 不复位 bleNotifyBound: 全局监听不随断连失效, 复位后重连会重复注册(同一帧处理两遍)
      uni.showToast({ title: "已断开" });
    },
    sendBleCmd(cmd) {
      if (!this.bleConnected || !this.bleDeviceId || !this.bleServiceId || !this.bleWriteCharId) return false;
      const text = cmd + "\n";
      const buf = new ArrayBuffer(text.length);
      const view = new Uint8Array(buf);
      for (let i = 0; i < text.length; i++) view[i] = text.charCodeAt(i);
      uni.writeBLECharacteristicValue({
        deviceId: this.bleDeviceId,
        serviceId: this.bleServiceId,
        characteristicId: this.bleWriteCharId,
        value: buf,
        writeType: 2,
        success: () => console.log("BLE cmd sent:", cmd),
        fail: (err) => console.error("BLE写失败(无响应写可能误报)", err)
      });
      return true;
    }
  }
};
</script>

<style scoped>
.container {
  padding: 24rpx;
  padding-bottom: calc(24rpx + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
  min-height: 100vh;
  min-height: 100dvh;
  background: #0e1116;
}
.status-card {
  background: #1b212c;
  border-radius: 16rpx;
  padding: 24rpx;
  margin-bottom: 20rpx;
}
.status-title {
  font-size: 26rpx;
  color: #7c8594;
  margin-bottom: 16rpx;
}
.status-line {
  display: flex;
  align-items: center;
  gap: 12rpx;
  font-size: 30rpx;
  font-weight: 600;
  color: #e9edf3;
  margin-bottom: 8rpx;
}
.status-line .dot {
  width: 16rpx;
  height: 16rpx;
  border-radius: 50%;
  background: #3d4655;
}
.status-line .dot.on {
  background: #67c23a;
}
.hint {
  margin-top: 12rpx;
  font-size: 22rpx;
  color: #7c8594;
  word-break: break-all;
}
.card {
  background: #1b212c;
  border-radius: 16rpx;
  padding: 24rpx;
  margin-bottom: 20rpx;
}
.btn.primary {
  background: #1b212c;
  color: #58a6ff;
  border: 2rpx solid #409eff;
  box-shadow: 0 0 12rpx rgba(64, 158, 255, 0.35);
  border-radius: 12rpx;
  font-size: 28rpx;
  box-sizing: border-box;
}
.dev-list {
  margin-top: 16rpx;
}
.dev-item {
  padding: 18rpx 12rpx;
  border-bottom: 1rpx solid #2a3242;
}
.dev-item.muted {
  color: #7c8594;
  text-align: center;
}
.dev-name {
  font-size: 28rpx;
  color: #e9edf3;
}
.dev-mac {
  font-size: 22rpx;
  color: #7c8594;
  word-break: break-all;
}
.op-title {
  font-size: 24rpx;
  color: #7c8594;
  margin-bottom: 8rpx;
}
.op-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 22rpx 8rpx;
  border-bottom: 1rpx solid #2a3242;
}
.op-row:active {
  background: #242c3a;
}
.op-name {
  font-size: 28rpx;
  color: #e9edf3;
}
.op-name.danger {
  color: #f56c6c;
}
.op-desc {
  font-size: 22rpx;
  color: #7c8594;
}
</style>
