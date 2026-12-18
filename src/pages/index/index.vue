<template>
  <view class="app" :class="'theme-' + themeId" :style="themeVars" @touchstart="onUserActivity">
    <!-- ======= 顶部 Header ======= -->
    <view class="top-bar">
      <view class="brand">
        <text class="brand-name">{{ brandName }}</text>
      </view>
      <view class="cloud-hint sleep" v-if="cloudAsleep" @click.stop="wakeCloud">已休眠 · 点击连接</view>
      <view class="cloud-hint" v-else-if="!bound" @click.stop="goBindPage">未绑定 · 点击扫码绑定</view>
      <view class="cloud-hint" v-else-if="claimPending">绑定校验中…</view>
      <view class="cloud-hint" v-else-if="!cloudConnected">网络异常</view>
      <view class="status-dots">
        <view class="sd" :class="{on: connected4g}">4G</view>
        <view class="sd" :class="{on: cloudConnected}">云</view>
      </view>
    </view>

    <!-- ======= 车身主视觉 ======= -->
    <view class="hero">
      <!-- 默认出厂图为居中车图(透明底); 用户更换后整张图铺满 Hero 块区作为背景 -->
      <image v-if="!customCarImg" class="hero-car" :src="carImg" mode="aspectFit" />
      <image v-else class="hero-bg" :src="carImg" mode="aspectFill" />
      <!-- 运行状态大字叠在车身图上 -->
      <view class="hero-badge" :class="{running: carRunning, starting: engineStarting}">
        <text class="hb-text">{{ carRunning ? "车辆启动" : (engineStarting ? "启动中…" : (startFailed ? "启动失败" : "车辆熄火")) }}</text>
        <text class="hb-sub" v-if="engineStarting">请稍候，发动机正在点火</text>
        <text class="hb-sub" v-else-if="startFailed">未确认着车，请检查车辆后重试</text>
      </view>
      <!-- 电压 / 电瓶状态浮动条 -->
      <view class="hero-meta">
        <view class="hm-cell" :class="{warn: !voltageNormal}">
          <text class="hm-val">{{ voltageDisplay }}</text>
          <text class="hm-label">电瓶</text>
        </view>
        <view class="hm-cell">
          <text class="hm-val" :class="{green: carRunning, dim: !carRunning}">{{ carRunning ? "就绪" : "待机" }}</text>
          <text class="hm-label">车机</text>
        </view>
        <view class="hm-cell">
          <text class="hm-val" :class="{green: carLock === true}">{{ lockText }}</text>
          <text class="hm-label">中控锁</text>
        </view>
        <view class="hm-cell">
          <text class="hm-val" :class="{green: doorOpen === false, dim: doorOpen === true}">{{ doorText }}</text>
          <text class="hm-label">车门</text>
        </view>
        <view class="hm-cell">
          <text class="hm-val" :class="{green: bleCtrlOn}">{{ bleCtrlOn ? "蓝牙" : "4G" }}</text>
          <text class="hm-label">通道</text>
        </view>
      </view>
    </view>

    <!-- ======= 核心功能 2x2 网格 ======= -->
    <view class="grid">
      <view class="gcard g-lock" :class="{inflight: lockInFlight}" @click="handleLock">
        <image class="gicon" :class="{flash: lockFlashActive}" :src="iconSrc('lock')" mode="aspectFit" />
        <text class="glabel">{{ lockInFlight ? "执行中…" : "锁车" }}</text>
      </view>
      <view class="gcard g-unlock" :class="{inflight: unlockInFlight}" @click="handleUnlock">
        <image class="gicon" :class="{flash: unlockFlashActive}" :src="iconSrc('lock-open')" mode="aspectFit" />
        <text class="glabel">{{ unlockInFlight ? "执行中…" : "解锁" }}</text>
      </view>
      <view class="gcard g-engine" :class="{inflight: engineInFlight}" @click="handleEngine">
        <image class="gicon" :class="{flash: engineFlashActive}" :src="iconSrc('power')" mode="aspectFit" />
        <text class="glabel">{{ engineInFlight ? "执行中…" : (carRunning ? "远程熄火" : "远程启动") }}</text>
      </view>
      <view class="gcard g-ble" @click="handleModuleBluetoothSwitch">
        <image class="gicon" :class="{flash: bleCtrlOn}" :src="iconSrc('bluetooth')" mode="aspectFit" />
        <text class="glabel">{{ bleCtrlOn ? "蓝牙控车中" : "蓝牙控车" }}</text>
      </view>
    </view>

    <!-- ======= 空调 + 菜单 同一行 ======= -->
    <view class="ac-foot-row">
      <!-- 空调卡: 左栏只读反馈, 右栏控制键, 风量/出风等全部在一级卡内完成 -->
      <view class="ac-card" :class="{dimmed: !carRunning, on: carCtrl.ac.acPower}">
        <view class="ac-head">
          <view class="ac-title-row">
            <view class="ac-snow" :class="{on: carCtrl.ac.acPower}"><image class="ac-snow-i" :src="iconSrc('snowflake')" mode="aspectFit" /></view>
            <text class="ac-title">空调</text>
          </view>
          <view class="ac-head-r">
            <text class="ac-badge" :class="{on: carCtrl.ac.acPower, boot: huBooting}">{{ huBooting ? "车机启动中" : (carCtrl.ac.acPower ? "运行中" : "已关闭") }}</text>
            <view class="ac-toggle" :class="{on: carCtrl.ac.acPower, locked: !carRunning}" @click.stop="handleAcPower">
              <view class="act-ring"><view class="act-bar"></view></view>
            </view>
          </view>
        </view>

        <!-- 左右分栏: 左=只读读数(不挂点击), 右=控制键 -->
        <view class="ac-split">
          <!-- 左栏: 只读(温度靠上; 风量/A-C 靠下, 与温度拉开距离) -->
          <view class="ac-fb">
            <view class="ac-fb-temp">
              <text class="ac-t-num">{{ tempDisplay }}</text>
              <text class="ac-t-unit">{{ tempUnit }}</text>
            </view>
            <view class="ac-fb-bot">
              <text class="ac-fb-lv" :class="{auto: fanLevelText === 'AUTO'}">{{ fanLevelText }}</text>
              <text class="ac-fb-ac" :class="{on: carCtrl.ac.acCompressor}">A/C</text>
            </view>
          </view>

          <!-- 右栏: 上行温度 −/+, 下行 A/C + AUTO(状态看左栏) -->
          <view class="ac-ctl">
            <view class="ac-c-row">
              <view class="ac-c-grp">
                <view class="ac-key" :class="{disabled: !tempCtrlEnabled}" @click.stop="tempMinus"><text class="ac-key-s">-</text></view>
                <view class="ac-key" :class="{disabled: !tempCtrlEnabled}" @click.stop="tempPlus"><text class="ac-key-s">+</text></view>
              </view>
            </view>
            <view class="ac-c-row">
              <view class="ac-c-grp">
                <view class="ac-key" :class="{disabled: !acCtrlEnabled}" @click.stop="handleAcCompressor"><text class="ac-key-t">A/C</text></view>
                <view class="ac-key" :class="{acc: autoFlash, disabled: !acCtrlEnabled}" @click.stop="cycleAuto"><text class="ac-key-t">AUTO</text></view>
              </view>
            </view>
          </view>
        </view>

        <!-- 二级: 详细控制入口 -->
        <view class="ac-more" :class="{disabled: !carRunning}" @click.stop="openAcSheet">
          <text class="ac-more-t">详细控制</text>
          <text class="ac-more-arrow">›</text>
        </view>
      </view>

      <!-- ======= 菜单单列(4行) ======= -->
      <view class="foot">
        <view class="foot-row" @click="goBlePage">
          <view class="fi-dot dot-blue"></view>
          <text class="fi-t">蓝牙</text>
          <text class="fi-arrow">›</text>
        </view>
        <view class="foot-row" @click="goSettings">
          <view class="fi-dot dot-purple"></view>
          <text class="fi-t">设置</text>
          <text class="fi-arrow">›</text>
        </view>
        <view class="foot-row">
          <text class="fi-t">15'熄火</text>
          <view class="dot-switch" :class="{on: autoStop15Min}" @click="onAutoStopChange"></view>
        </view>
        <view class="foot-row">
          <text class="fi-t">5'开空调</text>
          <view class="dot-switch" :class="{on: autoAc5Min}" @click="onAutoAcChange"></view>
        </view>
      </view>
    </view>

    <!-- ======= 空调详细控制(居中弹窗) ======= -->
    <view class="ac-dlg-mask" v-if="acSheetVisible" @click="closeAcSheet">
      <view class="ac-dlg" @click.stop>
        <view class="ad-head">
          <view class="ad-title-row">
            <view class="ad-badge" :class="{on: carCtrl.ac.acPower}"><text class="ad-ico">❄</text></view>
            <text class="ad-title">空调控制</text>
          </view>
          <view class="ad-close" @click="closeAcSheet"><text class="ad-close-t">✕</text></view>
        </view>

        <!-- 左右分栏: 左=只读反馈(车机上报), 右=控制键; 反馈区不挂点击, 控制不阻塞读数刷新 -->
        <view class="ad-body">
          <!-- 左栏: 只读状态(与一级卡同风格: 温度占上 2/3, 读数在下 1/3) -->
          <view class="ad-fb">
            <view class="ad-fb-temp">
              <text class="ad-fb-num">{{ tempDisplay }}</text>
              <text class="ad-fb-unit">{{ tempUnit }}</text>
            </view>
            <view class="ad-fb-bot">
              <view class="ad-fb-row">
                <text class="ad-fb-lb">风量</text>
                <text class="ad-fb-val" :class="{auto: fanLevelText === 'AUTO'}">{{ fanLevelText }}</text>
              </view>
              <view class="ad-fb-row">
                <text class="ad-fb-lb">出风</text>
                <text class="ad-fb-val">{{ windText }}</text>
              </view>
              <text class="ad-fb-ac" :class="{on: carCtrl.ac.acCompressor}">A/C</text>
            </view>
          </view>

          <!-- 右栏: 控制(一次点击一帧) -->
          <view class="ad-ctl">
            <view class="ad-c-row">
              <text class="ad-c-lb">温度</text>
              <view class="ad-c-grp">
                <view class="ad-key" :class="{disabled: !tempCtrlEnabled}" @click="tempMinus"><text class="ad-key-s">−</text></view>
                <view class="ad-key" :class="{disabled: !tempCtrlEnabled}" @click="tempPlus"><text class="ad-key-s">+</text></view>
              </view>
            </view>
            <view class="ad-c-row">
              <text class="ad-c-lb">风量</text>
              <view class="ad-c-grp">
                <view class="ad-key" :class="{disabled: !acCtrlEnabled}" @click="fanMinus"><text class="ad-key-s">−</text></view>
                <view class="ad-key" :class="{disabled: !acCtrlEnabled}" @click="fanPlus"><text class="ad-key-s">+</text></view>
              </view>
            </view>
            <view class="ad-c-row">
              <text class="ad-c-lb">出风</text>
              <view class="ad-c-grp">
                <view class="ad-key" :class="{on: windOn.up, disabled: !acCtrlEnabled}" @click="setWind('up')"><text class="ad-key-t">上风</text></view>
                <view class="ad-key" :class="{on: windOn.mid, disabled: !acCtrlEnabled}" @click="setWind('mid')"><text class="ad-key-t">中风</text></view>
                <view class="ad-key" :class="{on: windOn.down, disabled: !acCtrlEnabled}" @click="setWind('down')"><text class="ad-key-t">下风</text></view>
              </view>
            </view>
            <view class="ad-c-row">
              <text class="ad-c-lb">AUTO</text>
              <view class="ad-c-grp">
                <view class="ad-key" :class="{on: autoLast === 1, disabled: !acCtrlEnabled}" @click="sendAuto(1)"><text class="ad-key-t">1</text></view>
                <view class="ad-key" :class="{on: autoLast === 2, disabled: !acCtrlEnabled}" @click="sendAuto(2)"><text class="ad-key-t">2</text></view>
                <view class="ad-key" :class="{on: autoLast === 3, disabled: !acCtrlEnabled}" @click="sendAuto(3)"><text class="ad-key-t">3</text></view>
              </view>
            </view>
            <view class="ad-c-row">
              <text class="ad-c-lb">A/C</text>
              <view class="ad-c-grp">
                <view class="ad-key" :class="{on: carCtrl.ac.acCompressor, disabled: !acCtrlEnabled}" @click="handleAcCompressor"><text class="ad-key-t">A/C</text></view>
              </view>
            </view>
          </view>
        </view>

        <text class="ad-desc">空调关闭时按任意键，车机会自动开启｜出风可多选(上/中/下)，无车机反馈，按本地记录显示</text>
      </view>
    </view>

    <!-- ======= 二次确认弹窗 ======= -->
    <view class="modal-mask" v-if="confirmVisible" @click="closeConfirm">
      <view class="modal-card" @click.stop>
        <view class="modal-icon"><text class="modal-icon-t">!</text></view>
        <text class="modal-title">请确认操作</text>
        <text class="modal-msg">确定要{{ confirmContent }}吗？</text>
        <view class="modal-actions">
          <view class="modal-btn cancel" @click="closeConfirm">取消</view>
          <view class="modal-btn ok" @click="runConfirm">确认</view>
        </view>
      </view>
    </view>

    <view class="bottom-safe"></view>
  </view>
</template>

<script>
// 云通道: EMQX Serverless 直连 MQTT(WSS) 共享模块
import { mqttConnect, mqttDisconnect, publishCmd, publishCmdAck, clearBindingStorage, ownerFp, genOwnerToken } from "@/utils/cloud.js";
import { themeStyle } from "@/utils/theme.js";
import { ensureBlePermissions } from "@/utils/ble-perm.js";

// Air5101S 蓝牙服务UUID(手册值, 仅供参考——APP 通过动态发现自动匹配, 无需硬编码)
// Service:  0000ff00-f7e3-55b4-6c4c-9fd140100a16
// Notify:   0000ff01-f7e3-55b4-6c4c-9fd140100a16
// Write:    0000ff02-f7e3-55b4-6c4c-9fd140100a16

// 蓝牙配对密钥: 每车独立随机 bleKey(写入该车绑定码 b 字段, 与固件 device_config.ble_key 一致);
// 仅旧绑定数据没有 bleKey 时才退回按设备名派生(兼容旧版固件)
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


// ===== 链路说明 =====
// APP 直接连 Broker(WSS):
//   下发: 发布 car/<dev>/cmd  JSON {id, 指令...}(QoS1, 不 retain —— 设备离线时 broker 直接丢弃, 不会"上线补发")
//   上报: 订阅 car/<dev>/status (retain 全量快照, 设备状态变化/动作结束/收到命令时才发)
//   在线: 订阅 car/<dev>/online (上线 retain "1" / 掉线 LWT "0")
//   回执: 订阅 car/<dev>/ack    (设备收到指令即回 {id, code:200})
// 指令字段名沿用固件 onAttributesPush 解析的键名(engine_start_btn/relay2/relay3/ac_power/ac_switch/temp_up_btn/...)；
// sync=true 请设备立刻回一帧全量状态(顺带唤醒 CAN)。
// 出风三路各自独立的按键属性(车机可同时开上/中/下, 也可全关)
const WIND_KEY = { up: "wind_up_btn", mid: "wind_mid_btn", down: "wind_down_btn" };
// 车机 0x350 D3 的 23 档温度表(与固件 TEMP_TABLE 完全一致), 只用于"点一下立刻显示下一档"的乐观回显,
// 设备真实上报一到就以设备为准(超过 1.2s 没跟上也会自动退回设备值)
const TEMP_STEPS = ["LO","16","17","18","19","20","20.5","21","21.5","22","22.5","23","23.5","24","24.5","25","25.5","26","27","28","29","30","HI"];
// 温度只做单步 ±(temp_up_btn/temp_down_btn), 显示完全以设备上报的 temp_set_str 为准。
// 首页无操作 10 分钟自动断开 MQTT(省连接分钟), 点屏幕任意位置或“已休眠”提示即重连
const IDLE_DISCONNECT_MS = 10 * 60 * 1000;


export default {
  data() {
    return {
      pageVisible: false,   // 页面是否可见(首页在栈顶+App前台): 控制 MQTT 连接(不可见就断开省连接分钟)
      bound: false,         // 本机是否已绑定车辆(未绑定顶部提示“未绑定 · 点击扫码绑定”)
      claimPending: false,  // 刚扫码绑定, 等待车端确认 owner_claim(期间不因旧归属指纹误判被顶)
      claimRetryTimer: null,
      shareRevokeTimer: null,
      ownerLegacyWarned: false,
      cloudConnected: false, // APP 到 EMQX Broker 的 WSS 连接状态(仅代表本机云端通道)
      connected4g: false,   // 设备在线状态(订阅 car/<dev>/online: LWT + 上线 retain "1")
      onlineKnown: false,   // 是否已收到本次连接的 retained online(避免刚连上时误判离线拦截指令)
      cloudAsleep: false,   // 空闲 10 分钟自动断开后为 true(点屏幕自动重连)
      idleTimer: null,      // 空闲断开定时器
      tempTarget: null,       // 直调目标温度(仅用于丢弃陈旧上报的兼容逻辑; 界面已改为单步 ±)
      tempTargetTimer: null,
      acStepLast: 0,          // 最近一次单步下发(跨类闸门)
      acCatLast: { temp: 0, fan: 0, wind: 0, auto: 0 },   // 同类闸门
      tempOpt: null,          // 温度乐观回显(点一下立即显示下一档)
      tempOptTs: 0,
      tempOptTimer: null,
      fanOpt: null,           // 风量乐观回显(点一下立即显示下一档)
      fanOptTs: 0,
      fanOptTimer: null,

      unlockFlashActive: false,
      lockFlashActive: false,
      engineFlashActive: false,

      // 锁车/解锁/启动: 动作发送期间禁点(发送完成即释放; 固件侧另有 busy 互锁防重入)
      lockInFlight: false,
      unlockInFlight: false,
      engineInFlight: false,

      // 主题 CSS 变量串(设置页切换主题后写入 storage("appTheme"), onShow 注入根节点)
      themeVars: "",
      // 当前主题 id: 根节点挂 theme-xxx 类, 用于切换布局/按钮形态等结构变体
      themeId: "obsidian",
      // 左上角车辆名称(设置页可改, storage "brandName")
      brandName: "标致 408",
      // 车辆展示图: 默认出厂图(22款标致408 紫调贴纸插图, 透明底), 设置页更换后路径存 storage("carImagePath"), onShow 读取
      carImg: "/static/car_408.png",
      customCarImg: false,   // 是否已使用用户更换的图片(为 true 时铺满 Hero 块区作为背景)
      carRunning: false,   // 车辆启动状态(设备按动态电压基线相对判定: 2026-10-30 改电压判定——
      //                   原CAN判定在标致熄火后仍延迟几分钟, 反馈过慢; 2026-10-31 v2 无绝对13.5V阈值,
      //                   发电机发电电压超过电瓶静置基线即判启动, 持续3s确认/回落3s判熄火, 见固件;
      //                   2026-10-31: 状态仅由电压判定驱动——点引擎/锁车动作不再直接改此状态,
      //                   确认运转前显示"启动中"(engineStarting 过渡))
      acReady: true,       // 车机空调模块就绪(固件 ac_ready): false 时面板置灰, 防"按了没反应"
      engineStarting: false,
      engineStartingTimer: null,
      startFailTimer: null,       // 180s 仍未确认才判"启动失败"(与固件兜底同口径)
      startFailed: false,      // 启动动作已结束但没确认着车: 直接显示"启动失败"(不谎报熄火/不无限转圈)
      carLock: null,          // 中控锁实际状态(CAN 0x2AD D0 bit7 反馈): true=已锁 / false=未锁 / null=未收到
      doorOpen: null,         // 车门状态(CAN 0x036 D6 bit7 反馈): true=开 / false=关 / null=未收到
      huBooting: false,       // 远程启动后车机冷启动窗口(约20s): 卡片显示"车机启动中", 指令由固件排队
      huBootTimer: null,
      // 出风三路状态: 车机 0x350 D6 反馈 → wind_mode 位图(bit0上/bit1中/bit2下), 可同时开也可全关
      windMask: 0,
      acSheetVisible: false,  // 风量/出风二级面板
      autoFlash: 0,           // AUTO 按键按下闪烁(1/2/3/0): 一级卡单键循环时给一下视觉反馈
      autoLast: 0,            // AUTO 上次发送的档位(0=未按过)
      acCmdInFlight: false,   // 空调控制防连点(0.8s)
      acPending: {},          // 乐观状态等待设备回填: { ac_power/ac_switch: { value, until } }
                              // (2026-12-16: 总开关 acPower 也走这里——车机自动恢复空调时以反馈为准)
      bleCtrlOn: false,   // 蓝牙控车本地通道开关(不依赖云端): 开=只走蓝牙/关=只走4G
      carCtrl: {
        ac: {
          tempStr: "",   // 实际设定温度显示串(设备上报 t350反馈): "LO"/"16"/"25.5"/"26"/"HI"; 空=未收到
          carVoltage: null,  // 电瓶电压(设备上报 ADC0 分压)
          acPower: false,
          acCompressor: false,
          fanLevel: 0   // 风量档位(0关/1~3档/4自动), 来自 0x350 反馈
        }
      },
      autoStop15Min: false,
      autoAc5Min: false,
      autoFlagInFlight: false,  // 自动功能开关下发中(防连点互抵)
      bleConnected: false,
      bleDeviceId: "",
      bleServiceId: "",
      bleWriteCharId: "",
      blePaired: false,
      bleNotifyBound: false,   // 回传监听是否已注册(防重复注册; 断连时重置)
      bleReconnecting: false,  // 自动重连进行中(防重入)
      bleReconnectTimer: null, // 自动重连定时器(每6s重试, 连上即停)
      bleReconnectScanTimer: null, // 单轮扫描超时定时器
      bleTextBuf: "",      // 蓝牙透传文本缓冲区(按\n拆行)
      bleAuthTimer: null,  // 配对认证超时重试定时器
      bleAuthWatchTimer: null, // 认证兜底超时定时器(5s无OK:AUTH断开重连)
      heartbeatTimer: null, // 蓝牙心跳定时器(每5s ping)

      // 二次确认弹窗状态
      confirmVisible: false,
      confirmContent: "",
      confirmCallback: null,
    };
  },
  computed: {
    // 设定温度显示: 设备上报的实际设定温度(0x350反馈, 支持 LO/HI 与20-26半度档),
    // 未收到反馈时显示 "--"
    acTempDisplay() {
      const s = this.carCtrl.ac.tempStr;
      if (s === "LO" || s === "HI") return s;
      return s || "--";
    },
    acTempUnit() {
      const s = this.carCtrl.ac.tempStr;
      if (!s || s === "LO" || s === "HI") return "";
      return "℃";
    },
    // 风量显示: 0=关, 1~8=档, 10~13=自动 → 统一显示 AUTO(不再显示 A1/A2/A3)
    fanLevelText() {
      const lv = this.fanOptDisplay;
      if (lv >= 10 && lv <= 13) return "AUTO";
      if (lv >= 1 && lv <= 8) return String(lv);
      return "–";
    },
    // 风量显示取值: 点 ± 后 2.5s 内优先显示本地推的下一档, 车机真值到达即接管
    fanOptDisplay() {
      if (this.fanOpt != null && Date.now() - this.fanOptTs < 2500) return this.fanOpt;
      return this.carCtrl.ac.fanLevel;
    },
    // 自动风高亮: 以设备反馈为准(10~13 都按 AUTO 显示)
    autoActive() {
      const lv = this.carCtrl.ac.fanLevel;
      return lv >= 10 && lv <= 13;
    },
    // 出风方向: 真反馈(车机 wind_mode 位图), 不再本地猜
    windOn() {
      return { up: (this.windMask & 1) !== 0, mid: (this.windMask & 2) !== 0, down: (this.windMask & 4) !== 0 };
    },
    // 出风方向可多选(上/中/下任意组合)也可全不选
    windText() {
      const m = { up: "上", mid: "中", down: "下" };
      const on = ["up", "mid", "down"].filter((k) => this.windOn[k]).map((k) => m[k]);
      return on.length ? on.join("/") : "--";
    },
    tempDisplay() {
      // 点 ± 后先本地显示下一档(23 档表与固件一致), 设备真实值到达即接管, 超时也自动退回
      if (this.tempOpt && Date.now() - this.tempOptTs < 2500) return this.tempOpt;
      return this.acTempDisplay;
    },
    tempUnit() {
      return this.acTempUnit;
    },
    // 电瓶电压显示(顶部状态栏, 与归档版同位置): 未收到显示 --
    voltageDisplay() {
      const v = this.carCtrl.ac.carVoltage;
      return v != null ? v + "V" : "--";
    },
    // 电压正常判定: >11.5V 点亮(与归档版 voltageNormal 同阈值)
    voltageNormal() {
      const v = this.carCtrl.ac.carVoltage;
      return v != null && v > 11.5;
    },
    // 中控锁显示(CAN 0x2AD 反馈): 未收到显示 --
    lockText() {
      if (this.carLock === null) return "--";
      return this.carLock ? "已锁" : "未锁";
    },
    // 车门显示(CAN 0x036 反馈): 未收到显示 --
    doorText() {
      if (this.doorOpen === null) return "--";
      return this.doorOpen ? "开" : "关";
    },
    // 温度±可用: 车启动且车机空调模块就绪(未就绪按下去车机不响应)
    tempCtrlEnabled() {
      return this.carRunning && this.acReady;
    },
    // AC/风量/出风/AUTO 可用: 同上(空调关闭时按任意功能键车机会自动开空调)
    acCtrlEnabled() {
      return this.carRunning && this.acReady;
    }
  },
  onLoad() {
    this.loadSettings();
    // 蓝牙连接状态监听(注册一次): 意外断开时立即复位连接标志,
    // 使控制按钮 fallback 云端下发, 避免"看起来连着实际断了"导致控制失效
    // 注: H5 浏览器无该 API(蓝牙仅 App 端可用), 必须条件编译, 否则 H5 调试 onLoad 即报错
    // #ifdef APP-PLUS
    uni.onBLEConnectionStateChange((res) => {
      if (res.deviceId === this.bleDeviceId && !res.connected) {
        // 先无条件复位本地连接状态(模组重启/系统断开时, 即使页面在后台也会收到此事件;
        // 不复位会残留"已连接"状态, 之后按钮蓝牙写失败、配对也永不重发)
        this.bleConnected = false;
        this.blePaired = false;
        // ⚠️ bleNotifyBound 不能复位: uni.onBLECharacteristicValueChange 是全局注册,
        //   不会随断连失效; 复位后重连会再注册一次 → 同一帧被处理两遍
        //   (配对报文变成 "OK:AUTHOK:AUTH") → 永远配不上
        this.bleServiceId = "";
        this.bleWriteCharId = "";
        this.stopHeartbeat();
        // 页面不可见(后台/蓝牙管理页在前): 只复位, 不提示不重连(回到首页由 onShow 统一恢复)
        if (!this.pageVisible) return;
        // 蓝牙控车开关开: 断开后自动重连(等待手机蓝牙恢复/用户回到APP); 关=走4G不重连
        if (this.bleCtrlOn) {
          uni.showToast({ title: "蓝牙已断开，自动重连中", icon: "none" });
          this.autoReconnectBle();
        } else {
          uni.showToast({ title: "蓝牙已断开", icon: "none" });
        }
      }
    });
    // #endif
  },
  onShow() {
    this.pageVisible = true;
    // 应用主题(设置页切换后生效)
    const themeId = uni.getStorageSync("appTheme");
    this.themeId = themeId || "obsidian";
    this.themeVars = themeStyle(themeId);
    this.brandName = uni.getStorageSync("brandName") || "标致 408";
    // 首页已用 navigationStyle: custom, 无原生导航栏, 不再调 applyNavTheme
    // 读取自定义车辆图片(设置页更换后生效); 无则恢复默认出厂图
    const carImgPath = uni.getStorageSync("carImagePath");
    this.customCarImg = !!(carImgPath && carImgPath !== "");
    this.carImg = this.customCarImg ? carImgPath : "/static/car_408.png";
    // 旧版本地绑定没有 ownerToken(无法参与设备归属校验): 清掉并提示重新扫码, 防止旧手机抢回控制权
    const cd0 = uni.getStorageSync("currentDev");
    if (cd0 && cd0.dev && !cd0.ownerToken) {
      clearBindingStorage();
      uni.showToast({ title: "绑定已升级，请重新扫码绑定", icon: "none" });
    }
    this.bound = !!this.getCloudParams();
    this.cloudAsleep = false;
    this.startCloud();
    this.scheduleIdleTimer();
    // ⚠️ 2026-10-31: 自动功能(15'熄火/5'开空调)严格以 APP 实际勾选为准——不勾选不生效:
    //   删除原 syncAutoFlags 自动同步(它会把手动勾选过但设备端已执行复位/重启丢失的残留
    //   storage 再推给设备, 造成"没重新勾选却生效")。勾选状态以设备端上报为准,
    //   设备重启后 auto_stop15/auto_ac5 复位 false 上报 → 收到上报后自动把勾选取消, 需用户重新勾选
    // 回前台: 蓝牙控车开关开时重建连接+配对(模组可能重启过); 关=纯4G通道不连蓝牙
    this.ensureBleConnection();
  },
  onHide() {
    this.pageVisible = false;
    // 退到后台/进二级页: 立即断开 MQTT(免费额度按连接分钟计, 后台常连会持续烧额度;
    // 回首页 onShow 会重新连接并自动拿到 retained 最新状态), 同时清掉空闲定时器
    clearTimeout(this.idleTimer);
    this.idleTimer = null;
    this.stopCloud();
    // 温度目标 15s 兜底定时器停掉, 否则切后台后还会清状态
    clearTimeout(this.tempTargetTimer);
    // 兜底定时器被清掉后没人再把本地目标温度归零, 不复位会一直显示本地值(设备真实温度不再更新)
    this.tempTarget = null;
    // 离开首页(进蓝牙管理页/退后台): 停自动重连与心跳, 避免重连定时器持续尝试/心跳空转刷屏
    // 返回首页时 onShow 会重新触发 autoReconnectBle 恢复
    this.stopReconnect();
    this.stopHeartbeat();
  },
  onUnload() {
    clearTimeout(this.idleTimer);
    this.idleTimer = null;
    clearTimeout(this.huBootTimer);
    clearTimeout(this.tempTargetTimer);
    this.stopCloud();
    this.stopHeartbeat();
    this.stopReconnect();
    if (this.bleDeviceId) {
      uni.closeBLEConnection({ deviceId: this.bleDeviceId });
    }
    uni.closeBluetoothAdapter();
  },
  methods: {
    // ---------- EMQX 直连 MQTT ----------
    // 当前绑定参数(device-bind 保存): { host, port, dev, appUser, appPass, shareUser, sharePass, isShare, alias }
    getCloudParams() {
      const p = uni.getStorageSync("currentDev");
      if (!p || !p.host || !p.dev || !p.appUser || !p.ownerToken) return null;
      return p;
    },
    // 首页可见期间保持一条 WSS 连接: 订阅 status/online/ack; 断线由 mqtt.js 每 5s 自动重连
    startCloud() {
      const params = this.getCloudParams();
      if (!params) {
        // 未绑定(或已被其他手机顶下线解除绑定) → 顶部提示重新扫码
        this.bound = false;
        this.cloudConnected = false;
        this.connected4g = false;
        return;
      }
      this.bound = true;
      this.claimPending = !!params.claimPending;
      this.cloudAsleep = false;
      this.cloudConnected = false;
      this.connected4g = false;
      this.onlineKnown = false;
      mqttConnect(params, {
        onConnect: () => {
          this.cloudConnected = true;
          console.log("[MQTT] connected", params.dev);
          // 新扫码绑定/重新扫码: 连上即向设备申领归属(覆盖旧手机令牌)
          if (this.claimPending) this.sendOwnerClaim();
        },
        onDisconnect: () => {
          this.cloudConnected = false;
          this.onlineKnown = false;
          // 设备在线态以 retained online 为准; 但通道断了发不出指令 → 先按离线处理,
          // 重连后订阅会立刻收到 retained online 自动恢复
          this.connected4g = false;
        },
        onStatus: (attrs) => {
          this.applyStateJson(attrs);
        },
        onOnline: (on) => {
          this.onlineKnown = true;
          this.connected4g = !!on;
          // 设备刚上线时补发一次归属申领(绑定/重绑时设备可能正好离线)
          if (on && this.claimPending && this.cloudConnected) this.sendOwnerClaim();
          // 主码手机待执行的关闭共享/清除旧共享归属: 设备上线后补发
          if (on) this.maybeSendShareRevoke();
        },
        onAck: (ack) => {
          console.log("[MQTT] ack", ack && ack.id, ack && ack.code);
          if (ack && ack.code === 403 && !this.claimPending) {
            // 设备拒绝命令: 归属令牌不匹配(已被新手机顶掉)
            this.handleKicked();
          }
        },
        onKicked: () => {
          this.handleKicked();
        }
      });
      this.scheduleIdleTimer();
    },
    stopCloud() {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
      clearTimeout(this.claimRetryTimer);
      this.claimRetryTimer = null;
      clearTimeout(this.shareRevokeTimer);
      this.shareRevokeTimer = null;
      try { mqttDisconnect(); } catch (e) { /* ignore */ }
      this.cloudConnected = false;
      this.onlineKnown = false;
    },
    // 向设备发送归属申领(owner_claim): 成功后设备立即发带新 own_m/own_s 指纹的 status
    sendOwnerClaim() {
      const params = this.getCloudParams();
      if (!params || !this.cloudConnected) return Promise.resolve(false);
      return publishCmd(params, { owner_claim: true }, true).then((ok) => {
        console.log("[MQTT] owner claim", ok);
        return ok;
      });
    },
    // 主码手机清除共享归属: 用一个未知随机令牌覆盖设备 owner_share, 旧共享手机随即收到 403/指纹不匹配并自动解绑
    maybeSendShareRevoke() {
      const params = this.getCloudParams();
      if (!params || params.isShare || !params.shareRevokePending) return Promise.resolve(false);
      if (this.claimPending || !this.cloudConnected || !this.connected4g || !this.pageVisible) return Promise.resolve(false);
      clearTimeout(this.shareRevokeTimer);
      this.shareRevokeTimer = null;
      return publishCmdAck(params, { owner_claim: true, role: "share", owner: genOwnerToken() }, 5000).then((r) => {
        if (r && r.ok && r.code === 200) {
          this.markShareRevoked();
          return true;
        }
        if (r && r.offline) return false;   // 通道断开, 等下次 onOnline/onShow 重试
        const p2 = this.getCloudParams();
        if (this.pageVisible && p2 && !p2.isShare && p2.shareRevokePending) {
          this.shareRevokeTimer = setTimeout(() => this.maybeSendShareRevoke(), 3000);
        }
        return false;
      });
    },
    markShareRevoked() {
      const cd = uni.getStorageSync("currentDev") || {};
      if (cd.dev && cd.shareRevokePending) {
        cd.shareRevokePending = false;
        uni.setStorageSync("currentDev", cd);
        const devices = uni.getStorageSync("devices") || [];
        if (Array.isArray(devices)) {
          const i = devices.findIndex(x => x && x.host === cd.host && x.dev === cd.dev);
          if (i >= 0) {
            devices[i] = { ...devices[i], shareRevokePending: false };
            uni.setStorageSync("devices", devices);
          }
        }
      }
    },
    // 收到与本地 ownerToken 匹配的指纹: 归属确认, 清除 claimPending
    markOwnerClaimed() {
      this.claimPending = false;
      clearTimeout(this.claimRetryTimer);
      this.claimRetryTimer = null;
      const cd = uni.getStorageSync("currentDev") || {};
      if (cd.dev && cd.claimPending) {
        cd.claimPending = false;
        uni.setStorageSync("currentDev", cd);
        const devices = uni.getStorageSync("devices") || [];
        if (Array.isArray(devices)) {
          const i = devices.findIndex(x => x && x.host === cd.host && x.dev === cd.dev);
          if (i >= 0) {
            devices[i] = { ...devices[i], claimPending: false };
            uni.setStorageSync("devices", devices);
          }
        }
      }
      this.maybeSendShareRevoke();
    },
    // 被同一账号的另一台手机顶下线(设备归属指纹变化 / 旧 cliId 冲突):
    // 本机自动解除绑定并停止一切重连, 避免两台手机反复互踢
    handleKicked() {
      const d = uni.getStorageSync("currentDev") || {};
      const isShare = !!d.isShare;
      clearTimeout(this.claimRetryTimer);
      this.claimRetryTimer = null;
      clearTimeout(this.shareRevokeTimer);
      this.shareRevokeTimer = null;
      this.claimPending = false;
      this.stopCloud();
      this.stopReconnect();
      this.stopHeartbeat();
      this.bleConnected = false;
      this.blePaired = false;
      this.bleServiceId = "";
      this.bleWriteCharId = "";
      clearBindingStorage();
      this.bound = false;
      this.connected4g = false;
      this.cloudAsleep = false;
      this.carRunning = false;
      setTimeout(() => {
        uni.showModal({
          title: isShare ? "共享绑定已失效" : "已在其他手机绑定",
          content: isShare
            ? "该车辆的共享权限已被关闭或已由其他手机重新绑定，本机已自动解除共享绑定。如需继续使用，请重新扫码绑定。"
            : "该车辆已在另一台手机上绑定，本机已自动解除绑定。如需继续使用，请重新扫码绑定。",
          showCancel: false,
          confirmText: "去绑定",
          success: () => { this.goBindPage(); }
        });
      }, 60);
    },
    goBindPage() {
      uni.navigateTo({ url: "/pages/device-bind/device-bind" });
    },
    // 空闲 10 分钟自动断开: 每次触摸/操作重置定时器; 断开后点屏幕任意位置重连
    scheduleIdleTimer() {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
      if (!this.pageVisible || !this.getCloudParams()) return;
      this.idleTimer = setTimeout(() => this.enterCloudSleep(), IDLE_DISCONNECT_MS);
    },
    onUserActivity() {
      if (!this.pageVisible) return;
      if (this.cloudAsleep) {
        this.cloudAsleep = false;
        this.startCloud();
      }
      this.scheduleIdleTimer();
    },
    wakeCloud() {
      this.onUserActivity();
    },
    enterCloudSleep() {
      if (!this.pageVisible) return;
      this.idleTimer = null;
      this.stopCloud();
      this.cloudAsleep = true;
      this.connected4g = false;
    },
    waitCloudConnected(ms) {
      return new Promise((resolve) => {
        const t0 = Date.now();
        const tick = () => {
          if (this.cloudConnected) return resolve(true);
          if (!this.pageVisible || Date.now() - t0 >= ms) return resolve(false);
          setTimeout(tick, 100);
        };
        tick();
      });
    },
    // 刚连上 Broker 时 retained online 可能晚于 SUBACK 几十~几百 ms 到达, 短暂等它一下再判离线
    waitOnlineKnown(ms) {
      return new Promise((resolve) => {
        const t0 = Date.now();
        const tick = () => {
          if (this.onlineKnown || !this.cloudConnected || Date.now() - t0 >= ms) return resolve();
          setTimeout(tick, 80);
        };
        tick();
      });
    },
    // 请设备立即回一帧全量状态(固件收到 sync 立即发 retain status, 顺带唤醒 CAN 读最新状态)
    requestSync() {
      const params = this.getCloudParams();
      if (!params || !this.cloudConnected) return Promise.resolve(false);
      return publishCmd(params, { sync: true }, true);
    },
    // 下发指令(直连 MQTT):
    //   cmd 不 retain + 设备 clean session → 不存在"离线缓存、上线补发"问题;
    //   但设备离线时发布也送不到 → 仍要求云端已连 + 设备 online=1, 否则提示并拦截
    //   已休眠/连接中时先自动重连并等最多 2.5s, 让用户点一次就能直接下发
    apiSend(payload, silent) {
      const params = this.getCloudParams();
      if (!params) {
        if (!silent) uni.showToast({ title: "未绑定设备，请先扫码绑定", icon: "none" });
        return Promise.resolve(false);
      }
      if (this.claimPending) {
        if (!silent) uni.showToast({ title: "绑定校验中，请稍候", icon: "none" });
        return Promise.resolve(false);
      }
      this.scheduleIdleTimer();
      const sendNow = (skipOnlineWait) => {
        this.scheduleIdleTimer();
        if (!this.cloudConnected) {
          if (!silent) uni.showToast({ title: "云端未连接，指令未发送", icon: "none" });
          return Promise.resolve(false);
        }
        if (!this.connected4g && !this.onlineKnown && !skipOnlineWait) {
          return this.waitOnlineKnown(700).then(() => sendNow(true));
        }
        if (!this.connected4g) {
          console.warn("[MQTT] 设备离线, 指令已拦截:", payload);
          if (!silent) uni.showToast({ title: "车辆离线，指令未发送", icon: "none" });
          return Promise.resolve(false);
        }
        return publishCmd(params, payload, !!silent).then((ok) => {
          if (!ok && !silent) uni.showToast({ title: "指令发送失败", icon: "none" });
          return ok;
        });
      };
      if (!this.cloudConnected && this.pageVisible) {
        this.cloudAsleep = false;
        this.startCloud();
        return this.waitCloudConnected(2500).then((ok) => {
          if (!ok) {
            if (!silent) uni.showToast({ title: "云端未连接，指令未发送", icon: "none" });
            return false;
          }
          return new Promise((r) => setTimeout(r, 150)).then(() => sendNow(false));
        });
      }
      return sendNow(false);
    },
    loadSettings() {
      const stop = uni.getStorageSync("autoStop15Min");
      if (stop !== "" && stop !== null && stop !== undefined) {
        this.autoStop15Min = !!stop;
      }
      const ac = uni.getStorageSync("autoAc5Min");
      if (ac !== "" && ac !== null && ac !== undefined) {
        this.autoAc5Min = !!ac;
      }
      // 蓝牙控车通道开关(本地记忆, 不依赖云端): 开=只走蓝牙 / 关=只走4G
      const ble = uni.getStorageSync("bleCtrlOn");
      if (ble !== "" && ble !== null && ble !== undefined) {
        this.bleCtrlOn = !!ble;
      }
    },
    // 自动功能开关(首页右侧菜单, 2026-10-31 口径): 严格以本页实际勾选为准——勾选才生效,
    // 取消勾选立即下发 false 关闭设备端开关; 设备端为单次语义(执行完自动复位 false 上报,
    // 见 applyStateJson 同步取消勾选); 设备重启后状态复位, 需用户重新勾选(不做自动恢复)
    onAutoStopChange() {
      this.toggleAutoFlag("autoStop15Min", { auto_stop15: true }, "autoStop15Min");
    },
    onAutoAcChange() {
      this.toggleAutoFlag("autoAc5Min", { auto_ac5: true }, "autoAc5Min");
    },
    // 自动功能开关: 勾选后下发 true(固件到点执行并自动复位 false); 取消勾选下发 false 立即关闭。
    // 失败必须回滚——否则界面显示"已开启"而设备没收到, 用户以为会熄火/开空调
    toggleAutoFlag(field, onPayload, storageKey) {
      if (this.autoFlagInFlight) return;
      const next = !this[field];
      const payload = next ? onPayload : (field === "autoStop15Min" ? { auto_stop15: false } : { auto_ac5: false });
      this.autoFlagInFlight = true;
      this[field] = next;
      uni.setStorageSync(storageKey, next);
      const rollback = () => {
        this.autoFlagInFlight = false;
        this[field] = !next;
        uni.setStorageSync(storageKey, !next);
        uni.showToast({ title: "设置未下发，请检查设备在线", icon: "none" });
      };
      this.apiSend(payload).then((ok) => { if (!ok) rollback(); else this.autoFlagInFlight = false; }, rollback);
    },
    // ---------- 设备状态解析 ----------
    // 设备上报 JSON(EMQX retain status 全量快照) → 页面状态
    applyStateJson(attrs) {
      if (!attrs || typeof attrs !== "object") return;
      // ===== 设备端归属指纹校验 =====
      // own_m/own_s 由固件根据持久化的 owner_main/owner_share 计算; 本机令牌指纹对不上 → 说明已被新手机重新绑定
      const ownParams = this.getCloudParams();
      if (ownParams && ownParams.ownerToken) {
        const fpField = ownParams.isShare ? "own_s" : "own_m";
        if (attrs[fpField] === undefined) {
          // 旧固件没有归属字段: 兼容放行, 但提示一次升级
          if (this.claimPending) this.markOwnerClaimed();
          if (!this.ownerLegacyWarned) {
            this.ownerLegacyWarned = true;
            uni.showToast({ title: "固件版本较旧，建议升级固件", icon: "none", duration: 2500 });
          }
        } else {
          const remoteFp = String(attrs[fpField] || "");
          const myFp = ownerFp(ownParams.ownerToken);
          if (remoteFp === myFp) {
            if (this.claimPending || ownParams.claimPending) this.markOwnerClaimed();
          } else if (this.claimPending) {
            // 刚绑定的新手机: 设备可能还没处理完 owner_claim(或设备离线), 暂不定性;
            // 若在线但 1.5s 未生效则补发一次 claim
            if (this.cloudConnected && !this.claimRetryTimer) {
              this.claimRetryTimer = setTimeout(() => {
                this.claimRetryTimer = null;
                if (this.claimPending && this.cloudConnected) this.sendOwnerClaim();
              }, 1500);
            }
          } else {
            // 归属已变: 本机不是当前绑定手机 → 自动解绑并提示, 绝不抢回控制权
            this.handleKicked();
            return;
          }
        }
      }
      // 车辆启动状态: 熄火(false)时空调面板置灰; 设备按动态电压基线相对判定
      // (2026-10-30 起由电压判定, 不再依赖CAN帧——标致熄火后CAN还发几分钟导致反馈过慢;
      //  2026-10-31 v2: 发电电压持续3s确认启动/回落3s判熄火, 无绝对13.5V阈值, 见固件)
      if (attrs.car_running !== undefined) {
        this.carRunning = !!attrs.car_running;
        // 2026-10-31: 仅确认运转(true)时清除"启动中"过渡——设备端启动回执会先上报一次false,
        //   不能因此打断启动中显示; 启动失败由20s超时兜底复位
        if (attrs.car_running) {
          this.engineStarting = false;
          this.startFailed = false;
          clearTimeout(this.engineStartingTimer);
          clearTimeout(this.startFailTimer);
        }
      }
      // 车机空调模块就绪(固件 ac_ready): 0x350 已发帧, 或发动机确认运转满 15s。
      //   未就绪时按键置灰, 避免久停启动后"按了没反应"; 就绪到达立刻撤掉"车机启动中"提示
      if (attrs.ac_ready !== undefined) {
        this.acReady = !!attrs.ac_ready;
        if (this.acReady) this.stopHuBoot();
        else if (this.carRunning) this.startHuBoot();   // 保留 20s 计时兜底, 防固件异常不上报
      }
      // 出风方向: 车机真反馈(bit0上/bit1中/bit2下), 变化才写入, 避免无谓重渲染
      if (attrs.wind_mode !== undefined) {
        const wm = Number(attrs.wind_mode) || 0;
        if (wm !== this.windMask) this.windMask = wm;
      }
      // 空调总开关(0x350 D5 反馈, 2026-12-16): 车机"恢复上次空调状态"自动开启时,
      //   面板必须跟着显示"运行中"(原来只由点击决定 → 车机开着、APP 显示已关闭);
      //   用户点击后的 25s 内仍以乐观值为准(防陈旧的设备上报值把刚开的又拍回去)
      if (attrs.ac_power !== undefined && attrs.ac_power !== null) {
        this.carCtrl.ac.acPower = this.resolvePending("ac_power", !!attrs.ac_power);
        // 全量快照 ac_power=false → 温度读数一并清空(不依赖 temp_set_str 空串是否被携带)
        if (!this.carCtrl.ac.acPower) {
          this.carCtrl.ac.tempStr = "";
          this.tempOpt = null;
          clearTimeout(this.tempOptTimer);
        }
      }
      // 空调面板开关(2026-12-08 用户明确要求): 只由用户点击决定 ——
      //   ① 点完就保持, 不再被车机/平台上报值覆盖("自动回弹")
      //   ② 收到车机信号也不自动把面板点亮
      // 车机上报只用于温度/风量/A/C 这些"读数"。⚠️ 2026-12-08: 读数不再依赖面板开关是否点亮——
      //   固件已保证关机时上报 ac_switch=false / fan_level=0 / temp_set_str="", 陈旧值不会残留,
      //   所以冷启动(面板未点亮)也能看到真实读数; 面板开关本身仍只由用户点击控制。
      if (attrs.ac_switch !== undefined) {
        this.carCtrl.ac.acCompressor = this.resolvePending("ac_switch", !!attrs.ac_switch);
      }
      // 风量档位(0x350 D5 反馈): 0=关, 1~8=档, 10=自动
      if (attrs.fan_level !== undefined) {
        const lv = Number(attrs.fan_level) || 0;
        this.carCtrl.ac.fanLevel = lv;
        // 乐观值对账: 车机追平 → 立刻交还真实值; 1.2s 还没追上 → 以车机为准(放弃乐观值)
        if (this.fanOpt != null && (lv === this.fanOpt || Date.now() - this.fanOptTs > 1200)) {
          this.fanOptClear();
        }
      }
      // 实际设定温度显示串(0x350反馈): 空串=设备已关空调, 清空读数显示 "--"
      if (attrs.temp_set_str !== undefined && attrs.temp_set_str !== null) {
        const rep = String(attrs.temp_set_str);
        if (rep === "") {
          this.carCtrl.ac.tempStr = "";
          this.tempTarget = null;
          this.tempOpt = null;
          clearTimeout(this.tempTargetTimer);
          clearTimeout(this.tempOptTimer);
        } else {
          this.carCtrl.ac.tempStr = rep;
          // 乐观值对账: 车机已追平 → 立刻交还真实值; 1.2s 还没追上 → 以车机为准(放弃乐观值)
          if (this.tempOpt) {
            if (String(this.tempOpt) === rep || Date.now() - this.tempOptTs > 1200) {
              this.tempOpt = null;
              clearTimeout(this.tempOptTimer);
            }
          }
          // 设备追平目标 → 交还真实上报值
          if (this.tempTarget != null) {
            const tv = this.tempTarget;
            const rv = parseFloat(rep);
            const reached = String(tv) === rep ||
              (typeof tv !== "string" && isFinite(rv) && Math.abs(rv - tv) < 0.01);
            if (reached) {
              this.tempTarget = null;
              clearTimeout(this.tempTargetTimer);
            }
          }
        }
      }
      // 电瓶电压(ADC0 分压, 设备上报 double): 仅供展示
      if (attrs.car_voltage !== undefined && attrs.car_voltage !== null) {
        this.carCtrl.ac.carVoltage = Number(attrs.car_voltage);
      }
      // 中控锁(CAN 0x2AD 反馈, 只读): true=已锁 / false=未锁
      if (attrs.car_lock !== undefined && attrs.car_lock !== null) {
        this.carLock = !!attrs.car_lock;
      }
      // 车门(CAN 0x036 反馈, 只读): true=开 / false=关
      if (attrs.door_open !== undefined && attrs.door_open !== null) {
        this.doorOpen = !!attrs.door_open;
      }
      // 自动功能开关(2026-10-31 口径): 勾选才生效——勾选下发 true 后设备端到点执行,
      // 执行完毕设备端自动复位(false上报), APP 同步取消勾选+清本地记忆; 取消勾选下发 false 立即关闭;
      // 设备重启后复位 false → 收到上报后同步取消勾选, 需用户重新勾选(严格以设备端上报为准)
      // ⚠️ 下发中(inFlight)不采用设备上报: 发布到设备回状态之间可能有旧值在途,
      //   直接采用会把刚勾上的选择立刻弹回, 用户以为没生效
      if (!this.autoFlagInFlight) {
        if (attrs.auto_stop15 !== undefined && attrs.auto_stop15 !== null) {
          this.autoStop15Min = !!attrs.auto_stop15;
          uni.setStorageSync("autoStop15Min", this.autoStop15Min);
        }
        if (attrs.auto_ac5 !== undefined && attrs.auto_ac5 !== null) {
          this.autoAc5Min = !!attrs.auto_ac5;
          uni.setStorageSync("autoAc5Min", this.autoAc5Min);
        }
      }
    },
    // ---------- 车辆功能指令(云端属性下发) ----------
    // 二次确认: 设置页勾选后, 对应按钮先弹确认框; 未勾选直接执行
    confirmAction(key, title, fn) {
      const cfg = uni.getStorageSync("confirmActions") || {};
      if (!cfg[key]) {
        fn();
        return;
      }
      this.confirmContent = title;
      this.confirmCallback = fn;
      this.confirmVisible = true;
    },
    closeConfirm() {
      this.confirmVisible = false;
      this.confirmCallback = null;
    },
    runConfirm() {
      const fn = this.confirmCallback;
      this.confirmVisible = false;
      this.confirmCallback = null;
      if (fn) fn();
    },
    handleModuleBluetoothSwitch() {
      const title = this.bleCtrlOn ? "关闭蓝牙控车（切回4G）" : "开启蓝牙控车";
      this.confirmAction("ble", title, () => this.doModuleBluetoothSwitch());
    },
    doModuleBluetoothSwitch() {
      // 蓝牙控车总开关(本地通道选择, 不依赖云端/网络):
      // 开 = 只用蓝牙(本地直连模组, 无网络也能控; 未连接时提示, 不降级4G)
      // 关 = 只用4G(即使手机蓝牙开着也走云端)
      this.bleCtrlOn = !this.bleCtrlOn;
      uni.setStorageSync("bleCtrlOn", this.bleCtrlOn);
      if (this.bleCtrlOn) {
        uni.showToast({ title: "蓝牙控车已开启", icon: "none" });
        this.ensureBleConnection();   // 立即尝试连接(有上次MAC则直连)
      } else {
        this.stopReconnect();
        this.stopHeartbeat();
        uni.showToast({ title: "已切换为4G控车", icon: "none" });
      }
    },
    // 蓝牙连接认回+自动重连(开关打开/回前台时调用; 开关关闭时不连蓝牙)
    ensureBleConnection() {
      if (!this.bleCtrlOn) return;
      ensureBlePermissions().then((ok) => {
        if (ok) this.doEnsureBleConnection();
      });
    },
    doEnsureBleConnection() {
      if (!this.bleCtrlOn) return;
      const savedId = uni.getStorageSync("bleAutoDeviceId");
      uni.getConnectedBluetoothDevices({
        success: (res) => {
          const devs = (res && res.devices) || [];
          // 只认上次配对成功的设备; 不能用 devs[0] —— 系统里可能同时连着耳机等其它 BLE 设备,
          // 首次开启蓝牙控车(还没有 savedId)时不能随便抓一个连上
          const target = savedId ? devs.find(d => d.deviceId === savedId) : null;
          if (target) {
            // 无论本地 bleConnected 是什么, 都重新走服务发现+配对(配对状态以设备端为准)
            this.bleConnected = true;
            this.bleDeviceId = target.deviceId;
            this.getBleServices(target.deviceId);
          } else {
            // 系统层查不到(连接确已断开): 清残留状态再自动重连
            this.bleConnected = false;
            this.blePaired = false;
            this.bleServiceId = "";
            this.bleWriteCharId = "";
            this.autoReconnectBle();
          }
        },
        fail: () => {
          // 查询失败: 清残留状态走自动重连(直连上次MAC)
          this.bleConnected = false;
          this.bleServiceId = "";
          this.bleWriteCharId = "";
          this.autoReconnectBle();
        }
      });
    },
    handleUnlock() {
      if (this.unlockInFlight) return;
      this.confirmAction("unlock", "解锁", () => this.doUnlock());
    },
    doUnlock() {
      if (this.unlockInFlight) return;
      this.unlockInFlight = true;
      const done = () => { this.unlockInFlight = false; };
      // 蓝牙控车开启但未连上/未配对时必须回退4G, 否则指令被丢弃(实车"点了没反应")
      if (this.bleCtrlOn) {
        if (this.blePaired && this.sendBleCmd("unlock")) {
          this.unlockFlashActive = true;
          setTimeout(() => { this.unlockFlashActive = false; }, 1000);
          done(); return;
        }
        uni.showToast({ title: this.blePaired ? "蓝牙未连接，已切4G" : "蓝牙未配对，已切4G", icon: "none" });
      }
      this.apiSend({ relay3: true }).then(done, done);
      this.unlockFlashActive = true;
      setTimeout(() => { this.unlockFlashActive = false; }, 1000);
    },
    handleLock() {
      if (this.lockInFlight) return;
      this.confirmAction("lock", "锁车", () => this.doLock());
    },
    doLock() {
      if (this.lockInFlight) return;
      this.lockInFlight = true;
      const done = () => { this.lockInFlight = false; };
      if (this.bleCtrlOn) {
        if (this.blePaired && this.sendBleCmd("lock")) {
          this.lockFlashActive = true;
          setTimeout(() => { this.lockFlashActive = false; }, 1000);
          done(); return;
        }
        uni.showToast({ title: this.blePaired ? "蓝牙未连接，已切4G" : "蓝牙未配对，已切4G", icon: "none" });
      }
      this.apiSend({ relay2: true }).then(done, done);
      this.lockFlashActive = true;
      setTimeout(() => { this.lockFlashActive = false; }, 1000);
    },
    // 二次确认: 点击瞬间就定死"启动还是熄火", 确认后执行同一条指令。
    // ⚠️ 不能在确认回调里重新读 carRunning —— 弹窗停留期间状态上报可能刷新状态,
    //   会出现"确认的是启动、实际发了熄火"(或反向把车点着)的危险动作
    handleEngine() {
      if (this.engineInFlight) return;
      const start = !this.carRunning;
      this.confirmAction("engine", start ? "远程启动车辆" : "远程熄火", () => this.doEngine(start));
    },
    doEngine(start) {
      if (this.engineInFlight) return;
      if (typeof start !== "boolean") start = !this.carRunning;   // 兜底(非确认入口调用)
      this.engineInFlight = true;
      const release = () => { this.engineInFlight = false; };
      const t = setTimeout(release, 5000);
      const done = () => { clearTimeout(t); release(); };
      // 状态守卫: 与固件 runStart/runStop 守卫镜像 — 熄火才允许启动、运转才允许熄火;
      // "启动中"(engineStarting)期间同样不允许再发启动(否则重复下发, 固件只能丢弃)
      if (start && (this.carRunning || this.engineStarting)) {
        uni.showToast({ title: "车辆已在启动", icon: "none" }); done(); return;
      }
      if (!start && !this.carRunning && !this.engineStarting) {
        uni.showToast({ title: "车辆已熄火", icon: "none" }); done(); return;
      }
      const cmd = start ? "start" : "stop";
      let bleSent = false;
      if (this.bleCtrlOn) {
        // 未配对时蓝牙写会被固件拒绝(ERR:NOT_PAIRED) → 必须直接降级 4G
        bleSent = this.blePaired && this.sendBleCmd(cmd);
        if (!bleSent) {
          uni.showToast({ title: this.blePaired ? "蓝牙未连接，已切4G" : "蓝牙未配对，已切4G", icon: "none" });
        }
      }
      if (!bleSent) {
        // P0-1: 拆双语义 — engine_start_btn / engine_stop_btn 独立触发属性(只认 true)
        const p = this.apiSend(start ? { engine_start_btn: true } : { engine_stop_btn: true });
        // 离线被拦截时不要一直显示"启动中"(否则要等 65s 兜底才回滚)
        if (start) p.then((ok) => { if (!ok) { this.engineStarting = false; done(); } });
        else p.then(done, done);
      } else {
        done();
      }
      this.engineFlashActive = true;
      setTimeout(() => { this.engineFlashActive = false; }, 1000);
      if (start) {
        this.engineStarting = true;
        this.startFailed = false;
        this.startHuBoot();
        clearTimeout(this.engineStartingTimer);
        // 两段超时(2026-12-16 用户要求): 
        //   35s = 固件确认窗口(30s)走完 → 只提示"仍在确认", 不判死、不解除"启动中"(面板保持可用)
        //   180s = 与固件"启动未确认运转(超180s)"兜底同口径 → 此时才真正显示"启动失败"
        this.engineStartingTimer = setTimeout(() => {
          if (this.carRunning) return;
          uni.showToast({ title: "仍在确认启动，请稍候", icon: "none" });
          this.requestSync();
          clearTimeout(this.startFailTimer);
          this.startFailTimer = setTimeout(() => {
            if (this.carRunning) return;   // 期间确认了启动 → 不判失败
            this.engineStarting = false;
            this.startFailed = true;
            uni.showToast({ title: "启动失败，请检查车辆后重试", icon: "none" });
            this.requestSync();
          }, 145000);
        }, 35000);
        // 启动中的状态刷新由设备状态上报驱动
      } else {
        this.stopHuBoot();
      }
    },
    // ---------- 空调 ----------
    // 空调按键统一走 4G 下发; 蓝牙仅为启动/开关锁保底通道
    // 防连点 0.8s: 足够拦住误触连点, 又不影响连续调温
    sendAcCmd(payload) {
      if (this.acCmdInFlight) return Promise.resolve(false);
      this.acCmdInFlight = true;
      setTimeout(() => { this.acCmdInFlight = false; }, 800);
      return this.apiSend(payload);
    },
    // 乐观状态回填: 下发后先显示目标值, 设备旧值在途期间不覆盖;
    // 收到与目标一致的设备值 或 25s 超时后, 交还真实上报值
    // ⚠️ 原 5s 太短: 远程启动后车机冷启动, 固件要等 0x350 出现才发键(最多 30s),
    //   5s 一到就退回旧值(界面"已开→自动变回关闭"), 用户以为控制失败又按一次, 结果反而关掉
    markAcPending(id, value) {
      this.acPending[id] = { value: value, until: Date.now() + 25000 };
    },
    resolvePending(id, reported) {
      const p = this.acPending[id];
      if (!p) return reported;
      if (p.value === reported || Date.now() >= p.until) {
        delete this.acPending[id];
        return reported;
      }
      return p.value;
    },
    // 空调总开关: 2026-12-16 起"以车机反馈为准"(车机自动恢复上次空调状态时 APP 要显示运行中)
    //   · 点击后 25s 内保持乐观值(markAcPending), 之后交还真实上报值, 防平台旧值回弹
    //   · 下发 {ac_power:next} 目标态, 固件对比 0x350 反馈后补键
    handleAcPower() {
      // 0.8s 防连点: 连点时 UI 不能连翻
      if (this.acCmdInFlight) return;
      if (!this.carRunning) {
        uni.showToast({ title: "车辆未启动，空调面板不可操作", icon: "none" });
        return;
      }
      const next = !this.carCtrl.ac.acPower;
      this.carCtrl.ac.acPower = next;
      this.markAcPending("ac_power", next);
      if (!next) {
        // 面板关: 读数一起清空(温度"--"、A/C 熄灭、风量"--")
        this.carCtrl.ac.tempStr = "";
        this.carCtrl.ac.acCompressor = false;
        this.carCtrl.ac.fanLevel = 0;
        this.tempTarget = null;
        this.tempOpt = null;
        clearTimeout(this.tempTargetTimer);
        clearTimeout(this.tempOptTimer);
        this.fanOptClear();
        delete this.acPending.ac_switch;
      }
      this.sendAcCmd({ ac_power: next }).then((ok) => {
        // 只有"明确下发失败"(离线/网络)才回滚; 设备执行结果不覆盖开关
        if (ok) return;
        this.carCtrl.ac.acPower = !next;
        delete this.acPending.ac_power;
      });
    },
    // A/C(压缩机)开关: 下发目标态 ac_switch(true/false), 固件对比 0x350 D0 bit3 反馈后补键
    //   ⚠️ 不用触发型 ac_switch_btn: 车机是 toggle, 界面状态只要慢一拍就会"按关反而开"
    handleAcCompressor() {
      if (this.acCmdInFlight) return;   // 0.8s 防连点(同上, 避免 UI 与实车状态倒挂)
      if (!this.acCtrlEnabled) return;   // 熄火时不可操作
      const next = !this.carCtrl.ac.acCompressor;
      this.carCtrl.ac.acCompressor = next;
      this.markAcPending("ac_switch", next);
      this.sendAcCmd({ ac_switch: next }).then((ok) => {
        // 下发失败: 回滚 AC 显示状态
        if (ok) return;
        this.carCtrl.ac.acCompressor = !next;
        delete this.acPending.ac_switch;
      });
    },
    // 单步闸门(防手抖连点; 直连 MQTT 已无平台 1次/秒 限制, 闸门只用于防误触/防固件 5 帧队列溢出):
    //   同类 180ms, 跨类 80ms; 固件侧按键间隔 250ms, 5 帧内自动排队
    acStepBlocked(cat) {
      const now = Date.now();
      if (cat && now - (this.acCatLast[cat] || 0) < 180) return true;
      return now - this.acStepLast < 80;
    },
    // 温度/风量/出风/AUTO 单步: 每点一次发一帧(apiSend 已做云端连接/设备在线检查)
    sendAcStep(payload, cat) {
      const now = Date.now();
      if (this.acStepBlocked(cat)) return Promise.resolve(false);
      const params = this.getCloudParams();
      if (!params) {
        uni.showToast({ title: "未绑定设备", icon: "none" });
        return Promise.resolve(false);
      }
      this.acStepLast = now;
      if (cat) this.acCatLast[cat] = now;
      return this.apiSend(payload, false);
    },
    // 详细面板内温度 −/+: 每点一次发一次 0x364 温度按键, 显示始终以车机反馈为准
    //   (不再"目标温度 + 步数换算": 车机档位非均匀, 换算必偏)
    tempMinus() { this.stepTemp(-1); },
    tempPlus() { this.stepTemp(1); },
    stepTemp(d) {
      if (!this.tempCtrlEnabled) return;
      // 被闸门拦下的点击不推进显示, 否则会出现"显示走了两档、实际只发了一帧"
      if (this.acStepBlocked("temp")) return;
      // 乐观回显: 按 23 档表先走一档, 车机反馈到了就接管(没跟上 1.2s 后自动退回)
      const idx = TEMP_STEPS.indexOf(String(this.carCtrl.ac.tempStr));
      if (idx >= 0) {
        const ni = Math.max(0, Math.min(TEMP_STEPS.length - 1, idx + d));
        this.tempOpt = TEMP_STEPS[ni];
        this.tempOptTs = Date.now();
        clearTimeout(this.tempOptTimer);
        this.tempOptTimer = setTimeout(() => { this.tempOpt = null; }, 2500);
      }
      this.sendAcStep(d > 0 ? { temp_up_btn: true } : { temp_down_btn: true }, "temp");
    },
    // ---------- 空调一级直控(CAN 0x364): 温度 / 风量 / 出风 / AUTO / AC ----------
    // 设备反馈: 温度 / A/C / 风量(0关·1~8档·10自动) / 中控锁; 出风方向无反馈 → 按下仅做本地高亮
    // 远程启动后车机冷启动窗口: 卡片显示"车机启动中", 指令由固件排队到 0x350 出现再发
    startHuBoot() {
      this.huBooting = true;
      clearTimeout(this.huBootTimer);
      this.huBootTimer = setTimeout(() => { this.huBooting = false; }, 20000);
    },
    stopHuBoot() {
      this.huBooting = false;
      clearTimeout(this.huBootTimer);
      this.huBootTimer = null;
    },
    fanMinus() {
      if (!this.acCtrlEnabled) return;
      if (this.acStepBlocked("fan")) return;   // 被拦下的点击不推进回显
      this.fanStepEcho(-1);
      this.sendAcStep({ fan_down_btn: true }, "fan").then((ok) => { if (!ok) this.fanOptClear(); });
    },
    fanPlus() {
      if (!this.acCtrlEnabled) return;
      if (this.acStepBlocked("fan")) return;
      this.fanStepEcho(1);
      this.sendAcStep({ fan_up_btn: true }, "fan").then((ok) => { if (!ok) this.fanOptClear(); });
    },
    // 风量乐观回显: 只在结果确定时先显示(1~8 档内步进 / 关→1 档);
    //   AUTO(10~13) 下按风量键车机会自己退出自动, 退出后落哪一档不确定 → 不猜, 等真值
    fanStepEcho(delta) {
      const cur = this.fanOptDisplay;
      let next = null;
      if (cur >= 1 && cur <= 8) next = Math.min(8, Math.max(1, cur + delta));
      else if (cur <= 0) next = 1;
      if (next === null) return;
      this.fanOpt = next;
      this.fanOptTs = Date.now();
      clearTimeout(this.fanOptTimer);
      this.fanOptTimer = setTimeout(() => { this.fanOpt = null; }, 2500);
    },
    fanOptClear() {
      this.fanOpt = null;
      clearTimeout(this.fanOptTimer);
    },
    setWind(dir) {
      const key = WIND_KEY[dir];
      if (!key || !this.acCtrlEnabled) return;
      if (this.acStepBlocked("wind")) return;
      const p = {};
      p[key] = true;
      // 高亮由车机 wind_mode 反馈驱动, 这里不做本地翻转(避免和真反馈打架)
      this.sendAcStep(p, "wind");
    },
    // 按当前主题取图标: static/svg/<主题>/<name>.svg, 各主题线宽/端点不同
    iconSrc(name) {
      return "/static/svg/" + (this.themeId || "obsidian") + "/" + name + ".svg";
    },
    openAcSheet() {
      if (!this.carRunning) return;
      this.acSheetVisible = true;
    },
    closeAcSheet() {
      this.acSheetVisible = false;
    },
    // AUTO 三档: 车机只有 AUTO1/2/3 三个按键(没有"关闭"), 一级卡用单键循环 1→2→3→1
    // 想退出 AUTO 用详细面板里的风量±或出风方向(车机会自己退出 AUTO)
    cycleAuto() {
      this.sendAuto(this.autoLast >= 3 ? 1 : this.autoLast + 1);
    },
    sendAuto(n) {
      if (!this.acCtrlEnabled || !n) return;
      this.autoLast = n;
      this.autoFlash = n;
      setTimeout(() => { this.autoFlash = 0; }, 300);
      const p = {};
      p["auto" + n + "_btn"] = true;
      this.sendAcStep(p, "auto").then((ok) => {
        if (!ok && this.autoLast === n) this.autoLast = 0;
        if (!ok) this.fanOptClear();
      });
      // AUTO 乐观回显: 先显示 AUTO(10~13 都显示 AUTO), 车机真值到达或 1.2s 后对账
      this.fanOpt = 9 + n;
      this.fanOptTs = Date.now();
      clearTimeout(this.fanOptTimer);
      this.fanOptTimer = setTimeout(() => { this.fanOpt = null; }, 2500);
    },
    // ---------- 蓝牙 ----------
    // 跳转蓝牙管理页(搜索/连接/配对/断开/解除配对都在独立页面, 首页只跑自动重连+手动控制)
    goBlePage() {
      uni.navigateTo({ url: "/pages/ble/ble" });
    },
    // 跳转设置页(独立二级菜单: 车辆图片/连接信息/模块重置; 自动功能开关已移至首页右侧菜单)
    goSettings() {
      uni.navigateTo({ url: "/pages/settings/settings" });
    },
    // 认证超时兜底: 连接后5s未认证成功(OK:AUTH)则断开重连
    // 覆盖"系统缓存认为已连接/实际已断"的假死(认回路径)和"连接成功但auth写不出去"的失败路径
    startAuthWatch() {
      clearTimeout(this.bleAuthWatchTimer);
      this.bleAuthWatchTimer = setTimeout(() => {
        if (this.bleConnected && !this.blePaired) {
          console.log("[BLE] 认证超时(5s无OK:AUTH), 断开重连");
          this.bleConnected = false;
          uni.closeBLEConnection({ deviceId: this.bleDeviceId });
          this.autoReconnectBle();
        }
      }, 5000);
    },
    // 自动重连: 手机蓝牙恢复/回到APP时, 直接连上次成功的 Air5101S
    // 连接成功后: 令牌免密配对 → 心跳(保持连接活性); 无任何自动解锁/锁车(纯手动控制通道)
    autoReconnectBle() {
      // #ifdef APP-PLUS
      if (this.bleConnected || this.bleReconnecting) return;
      if (!this.bleCtrlOn) return;           // 蓝牙控车开关关: 不自动连(纯4G通道)
      const savedId = uni.getStorageSync("bleAutoDeviceId");
      if (!savedId) return;
      const that = this;
      const tryConnect = () => {
        if (that.bleConnected) { that.stopReconnect(); return; }
        that.bleReconnecting = true; // 重连进行中: 断开防抖锁车定时器据此判断是否跳过(重连成功前不锁车)
        uni.openBluetoothAdapter({
          success: () => {
            // 直接连上次成功连接的MAC: 国产ROM会过滤bonded设备的App扫描回调(系统蓝牙能看到, App扫不到),
            // 直接createBLEConnection绕开扫描, 只要模块在广播(可用设备里能看到)就能连上
            uni.createBLEConnection({
              deviceId: savedId,
              success: () => {
                that.bleReconnecting = false;
                that.bleConnected = true;
                that.bleDeviceId = savedId;
                uni.setStorageSync("bleAuto", true);
                uni.setStorageSync("bleAutoDeviceId", savedId);
                that.stopReconnect();
                that.getBleServices(savedId);
              },
              fail: (err) => {
                // 直接连失败(模块未广播/系统连接残留未清): 下轮6s后重试
                that.bleReconnecting = false;
                console.log("[BLE] 直接连MAC失败, 下轮重试:", JSON.stringify(err));
              }
            });
          },
          fail: () => {
            that.bleReconnecting = false; // 手机蓝牙未开启: 下一轮定时器继续重试
          }
        });
      };
      tryConnect();
      // 每6s重试直到连上: 信号边缘闪断后需快速重连, 在6s防抖锁车前重连成功则取消锁车;
      // 连接成功/onShow 时 stopReconnect 停止该定时器, 不持续骚扰
      clearInterval(this.bleReconnectTimer);
      this.bleReconnectTimer = setInterval(() => {
        if (this.bleConnected) { this.stopReconnect(); return; }
        tryConnect();
      }, 6000);
      // #endif
    },
    stopReconnect() {
      this.bleReconnecting = false;
      clearInterval(this.bleReconnectTimer);
      this.bleReconnectTimer = null;
      clearTimeout(this.bleReconnectScanTimer);
      this.bleReconnectScanTimer = null;
      try { uni.stopBluetoothDevicesDiscovery(); } catch (e) {}
    },
    getBleServices(deviceId) {
      // 动态发现: 遍历所有服务, 找含"可写特征"的服务作为控制通道
      // (Air5101S 使用自定义 0000FF00 段 UUID, 不依赖固定 UUID, 兼容性好)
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
                  // 开启通知(接收设备回传)
                  if (notifyCh) {
                    uni.notifyBLECharacteristicValueChange({
                      deviceId,
                      serviceId: svc.uuid,
                      characteristicId: notifyCh.uuid,
                      state: true,
                      success: () => {
                        // 监听只注册一次(断连后连接级监听自动失效; offBLECharacteristicValueChange 在部分基座不存在, 不用它)
                        if (!this.bleNotifyBound) {
                          this.bleNotifyBound = true;
                          uni.onBLECharacteristicValueChange((res3) => {
                            // 用当前连接的 deviceId 过滤(不能捕获首次连接的 deviceId, 否则换车后收不到回传)
                            if (res3.deviceId === this.bleDeviceId) {
                              this.handleBleData(res3.value);
                            }
                          });
                        }
                      },
                      fail(err) {
                        console.error("开启notify失败", err);
                      }
                    });
                  }
                  // 服务特征就绪: 发起配对认证(幂等, 每次连接/回前台重发确认)
                  this.startAuthWatch();
                  this.sendBleAuth();
                }
              },
              fail(err) {
                console.error("获取特征失败", err);
              }
            });
          });
          // 没有找到可写服务
          setTimeout(() => {
            if (!found) {
              uni.showToast({ title: "未找到控制服务", icon: "none" });
            }
          }, 3000);
        },
        fail(err) {
          console.error("获取服务失败", err);
        }
      });
    },
    handleBleData(arrayBuffer) {
      const bytes = new Uint8Array(arrayBuffer);
      // 文本帧(透传回传, 如 OK:PAIRED xxx / OK:AUTH / ERR:NOT_PAIRED)
      let text = "";
      for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
      this.handleBleText(text);
    },
    // 解析蓝牙透传回传的文本指令
    handleBleText(text) {
      this.bleTextBuf = (this.bleTextBuf || "") + text;
      let idx;
      while ((idx = this.bleTextBuf.indexOf("\n")) >= 0) {
        const line = this.bleTextBuf.slice(0, idx).trim();
        this.bleTextBuf = this.bleTextBuf.slice(idx + 1);
        if (!line) continue;
        console.log("BLE recv:", line);
        if (line.indexOf("OK:PAIRED ") === 0) {
          // 首次配对成功, 保存设备端下发的配对令牌(以后免密重连)
          const token = line.slice(10).trim();
          if (token) uni.setStorageSync("bleToken", token);
          this.blePaired = true;
          clearTimeout(this.bleAuthTimer);
          this.onBleAuthed();
        } else if (line === "OK:AUTH") {
          this.blePaired = true;
          clearTimeout(this.bleAuthTimer);
          this.onBleAuthed();
        } else if (line === "ERR:AUTH_LOCK") {
          // 固件侧连续 5 次鉴权失败锁 60s, 期间任何 auth 都不处理
          this.blePaired = false;
          clearTimeout(this.bleAuthTimer);
          uni.showToast({ title: "尝试次数过多，请 60 秒后重试", icon: "none" });
        } else if (line === "ERR:AUTH") {
          // 配对认证失败: 若本地存有令牌(令牌被设备端重置/换手机重配过),
          // 清除令牌并降级用初始密钥重试——设备端连续3次令牌错误后允许密钥重置配对(防死锁闭环)
          // 若本来就没令牌(密钥本身错), 直接提示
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
          // 设备端未配对(本地令牌丢了/设备重置过): 清配对态并重新认证, 恢复后指令才可用
          this.blePaired = false;
          this.sendBleAuth();
          uni.showToast({ title: "蓝牙未配对，正在重新配对", icon: "none" });
        } else if (line === "ERR:RUNNING") {
          // 固件判定"发动机已运转"而拒绝启动: 多半是电瓶电压被误判(熄火静置≥13.0V)
          uni.showToast({ title: "车辆被判为已启动，请先熄火/检查电压", icon: "none" });
          this.engineStarting = false;
          clearTimeout(this.engineStartingTimer);
        } else if (line === "ERR:BUSY") {
          uni.showToast({ title: "设备正忙，请稍后再试", icon: "none" });
          this.engineStarting = false;
          clearTimeout(this.engineStartingTimer);
        } else if (line === "OK:UNPAIRED") {
          uni.removeStorageSync("bleToken");
          this.blePaired = false;
          uni.showToast({ title: "已解除配对" });
        }
      }
    },
    // 蓝牙连接认证通过: 恢复心跳(保持连接活性/供UI显示); 无自动解锁(蓝牙仅手动控制通道)
    onBleAuthed() {
      if (!this.pageVisible) return;
      clearTimeout(this.bleAuthWatchTimer);
      this.startHeartbeat();
    },
    // 发送配对认证: 已存令牌用令牌, 首次用内置密钥
    // 连接回调成功≠模块透传就绪: 延迟1.5s等UT:CONNECTED后再发; 3s未配对成功自动重试(最多3次)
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
    // 蓝牙发送文本指令(如 "start\n"), 返回是否已通过蓝牙发送
    // Air5101S 写特征(0000FF02)实际只响应"无响应写": Android 用 writeType=2(writeNoResponse)
    // 无响应写没有ACK, 10007 回调可能是 Android 误报(数据实际已进入模块) — 以设备端日志 "BLE: xxx" 为准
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
        writeType: 2,   // Android: 2=writeNoResponse(Air5101S 无响应写)
        success: () => {
          console.log("BLE cmd sent:", cmd);
        },
        fail: (err) => {
          if (cmd === "ping") {
            // 心跳ping失败: 大概率连接已断, 简短提示不刷屏(真实连接状态以断开事件/重连为准)
            console.warn("BLE ping写失败(连接可能断开):", (err && err.errMsg) || "");
          } else {
            console.error("BLE写失败(无响应写无ACK, 可能误报; 以设备端日志'BLE: xxx'为准)", "dev:", this.bleDeviceId, "svc:", this.bleServiceId, "ch:", this.bleWriteCharId, err);
            // 蓝牙控车开关显式决定通道: 蓝牙模式写失败仅提示, 不降级4G(用户选择蓝牙即本地控制)
            uni.showToast({ title: "蓝牙指令发送失败", icon: "none" });
          }
        }
      });
      return true;
    },
    // 心跳: 连接期间每5s发一次ping, 保持连接活性(设备端无自动锁车逻辑)
    startHeartbeat() {
      this.stopHeartbeat();
      this.heartbeatTimer = setInterval(() => {
        this.sendBleCmd("ping");
      }, 5000);
    },
    stopHeartbeat() {
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
    }
  }
};
</script>

<style scoped>
/* ============ 设计 Token ============ */
.app {
  /* 固定一屏: 高度锁死视口, 内部纵向 flex 按比例铺满, 不再出现滚动 */
  height: 100vh;
  height: 100dvh;
  padding: 12rpx 22rpx 0;
  /* 自定义导航(navigationStyle: custom): 原生导航栏整条已去掉,
     页面自己顶到状态栏下, 需要补状态栏高度, 避免内容被时间/信号栏遮挡 */
  padding-top: calc(var(--status-bar-height, 0px) + 12rpx);
  /* 底部安全区(iPhone 小白条), 不支持 env() 时退回 8rpx */
  padding-bottom: 8rpx;
  padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 8rpx);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background: var(--bg-grad);
  color: var(--text, #e9edf3);
  font-family: var(--font-family, -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif);
  overflow: hidden;
}
@media screen and (max-height: 640px) {
  .app {
    height: auto;
    min-height: 100vh;
    overflow-x: hidden;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }
  .hero {
    flex: none;
    height: 34vh;
    min-height: 200rpx;
  }
  .grid {
    flex: none;
    height: 250rpx;
  }
  .ac-foot-row {
    flex: none;
    height: 390rpx;
  }
}
.app::before {
  /* 右上角柔光球, 雅阁同款装饰 */
  content: "";
  position: fixed;
  top: -160rpx;
  right: -160rpx;
  width: 560rpx;
  height: 560rpx;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 40%, rgba(var(--accent2-rgb), 0.28), rgba(var(--accent2-rgb), 0) 70%);
  pointer-events: none;
  z-index: 0;
}
.app::after {
  content: "";
  position: fixed;
  bottom: -200rpx;
  left: -120rpx;
  width: 520rpx;
  height: 520rpx;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 50%, rgba(var(--accent-rgb), 0.18), rgba(var(--accent-rgb), 0) 70%);
  pointer-events: none;
  z-index: 0;
}

/* ============ Top Bar ============ */
.top-bar {
  position: relative;
  z-index: 1;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20rpx;
}
.brand {
  display: flex;
  align-items: baseline;
  gap: 6rpx;
}
.brand-name {
  font-size: 34rpx;
  font-weight: 600;
  letter-spacing: 0.4rpx;
  color: var(--text, #ffffff);
  text-shadow: var(--sticker-text, none);
}
.cloud-hint {
  font-size: 22rpx;
  color: var(--warn);
  background: rgba(var(--warn-rgb), 0.12);
  padding: 6rpx 16rpx;
  border-radius: var(--pill-radius, 24rpx);
}
.cloud-hint.sleep {
  color: var(--text-muted, #7c8594);
  background: var(--glass, rgba(255, 255, 255, 0.06));
}
.status-dots {
  display: flex;
  gap: 10rpx;
}
.sd {
  font-size: 18rpx;
  color: var(--text-dim, rgba(233, 237, 243, 0.4));
  background: var(--glass, rgba(255, 255, 255, 0.06));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.08));
  padding: 5rpx 12rpx;
  border-radius: var(--pill-radius, 18rpx);
}
.sd.on {
  color: var(--accent);
  border-color: rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.12);
  box-shadow: 0 0 12rpx rgba(var(--accent-rgb), 0.35);
}

/* ============ Hero 主视觉 ============ */
.hero {
  position: relative;
  z-index: 1;
  width: 100%;
  /* 高度由 flex 分配: 屏幕越高车图区越大, 保证整屏铺满 */
  flex: 4.4 1 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hero-grad);
  border-radius: var(--card-radius, 28rpx);
  border: none;
  box-shadow: var(--card-shadow, none);
  overflow: hidden;
  margin-bottom: 16rpx;
}
.hero-car {
  width: 92%;
  height: 88%;
  /* 车色随主题变化(--car-filter 由 utils/theme.js 注入) */
  filter: var(--car-filter, none) var(--car-shadow, drop-shadow(0 30rpx 60rpx rgba(0, 0, 0, 0.5)));
}
/* 自定义车辆图: 铺满整个 Hero 块区(等价 background-size: cover) */
.hero-bg {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
}
.hero-badge {
  position: absolute;
  z-index: 1;
  top: 26rpx;
  left: 30rpx;
  padding: 12rpx 20rpx;
  background: var(--chip-bg, rgba(0, 0, 0, 0.35));
  backdrop-filter: blur(20rpx);
  border-radius: var(--btn-radius-sm, 16rpx);
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.08));
}
.hb-text {
  display: block;
  font-size: 24rpx;
  font-weight: 600;
  color: var(--text-dim, rgba(233, 237, 243, 0.5));
  letter-spacing: 0.4rpx;
}
.hero-badge.running .hb-text {
  color: var(--ok);
}
.hero-badge.starting .hb-text {
  color: var(--amber);
}
.hb-sub {
  display: block;
  font-size: 18rpx;
  color: var(--text-dim, rgba(233, 237, 243, 0.4));
  margin-top: 4rpx;
}
.hero-meta {
  position: absolute;
  z-index: 1;
  bottom: 20rpx;
  left: 40rpx;
  right: 40rpx;
  display: flex;
  justify-content: space-between;
  gap: 10rpx;
}
.hm-cell {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 9rpx 0;
  background: var(--chip-bg, rgba(0, 0, 0, 0.36));
  backdrop-filter: blur(16rpx);
  border-radius: var(--btn-radius-sm, 16rpx);
  border: 1rpx solid var(--line-weak, rgba(255, 255, 255, 0.06));
}
.hm-val {
  font-size: 24rpx;
  font-weight: 600;
  color: var(--text, #ffffff);
  text-shadow: var(--sticker-text, none);
  line-height: 1.1;
}
.hm-val.green { color: var(--ok); }
.hm-val.dim { color: var(--text-dim, rgba(233, 237, 243, 0.45)); }
.hm-cell.warn .hm-val { color: var(--warn); }
.hm-label {
  font-size: 16rpx;
  letter-spacing: 0.4rpx;
  color: var(--text-muted, rgba(233, 237, 243, 0.55));
  margin-top: 2rpx;
}

/* ============ 功能网格 2x2 ============ */
.grid {
  position: relative;
  z-index: 1;
  flex: 1.55 1 0;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  /* 两行等高, 随容器高度自适应(不再写死 136rpx) */
  grid-template-rows: 1fr 1fr;
  gap: 10rpx;
  margin-bottom: 12rpx;
}
.gcard {
  height: auto;
  min-height: 0;
  padding: 6rpx;
  border-radius: var(--btn-radius, 20rpx);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  background: var(--glass-grad, linear-gradient(160deg, rgba(255, 255, 255, 0.06) 0%, rgba(255, 255, 255, 0.02) 100%));
  border: var(--btn-line, 1rpx solid var(--line, rgba(255, 255, 255, 0.08)));
  box-shadow: var(--btn-shadow, var(--card-shadow, none));
  box-sizing: border-box;
  transition: all 0.2s ease;
}
.gcard:active { transform: scale(0.97); }
.gcard.g-lock { background: linear-gradient(160deg, rgba(var(--accent-rgb), 0.18) 0%, rgba(var(--accent-rgb), 0.06) 100%); }
.gcard.g-unlock { background: linear-gradient(160deg, rgba(var(--ok-rgb), 0.16) 0%, rgba(var(--ok-rgb), 0.04) 100%); }
.gcard.g-engine { background: linear-gradient(160deg, rgba(var(--amber-rgb), 0.16) 0%, rgba(var(--amber-rgb), 0.04) 100%); }
.gcard.g-ble { background: linear-gradient(160deg, rgba(var(--accent2-rgb), 0.18) 0%, rgba(var(--accent2-rgb), 0.04) 100%); }
/* inflight: 动作执行期间禁点, 视觉降饱和+光标不变(移动端无cursor) */
.gcard.inflight {
  opacity: 0.55;
  pointer-events: none;
  filter: saturate(0.4);
}
.gicon {
  width: 46rpx;
  height: 46rpx;
  filter: var(--icon-filter, brightness(0) invert(1));
  opacity: 0.9;
}
.gicon.flash {
  opacity: 1;
  transform: scale(1.15);
  transition: all 0.2s ease;
  filter: var(--icon-filter, brightness(0) invert(1)) drop-shadow(0 0 12rpx var(--icon-glow, rgba(255, 255, 255, 0.6)));
}
.glabel {
  font-size: 22rpx;
  color: var(--text-soft, rgba(255, 255, 255, 0.92));
  font-weight: 500;
  letter-spacing: 0.4rpx;
  text-shadow: var(--sticker-text, none);
}

/* ============ 空调 + 菜单 横排容器 ============ */
.ac-foot-row {
  position: relative;
  z-index: 1;
  display: flex;
  gap: 12rpx;
  margin-bottom: 0;
  flex: 2.7 1 0;
  min-height: 0;
}

/* ============ 空调大卡(一级直控) ============ */
.ac-card {
  position: relative;
  z-index: 1;
  flex: 17;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: var(--glass-grad, linear-gradient(160deg, rgba(255, 255, 255, 0.07) 0%, rgba(255, 255, 255, 0.02) 100%));
  border: var(--btn-line, 1rpx solid var(--line, rgba(255, 255, 255, 0.08)));
  border-radius: var(--card-radius, 26rpx);
  box-shadow: var(--btn-shadow, var(--card-shadow, none));
  box-sizing: border-box;
  padding: 16rpx 16rpx 14rpx;
  transition: opacity 0.25s ease, transform 0.12s ease;
}
.ac-card.dimmed {
  opacity: 0.38;
}
.ac-card.on {
  border-color: rgba(var(--ok-rgb), 0.3);
}
.ac-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8rpx;
}
.ac-title-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.ac-snow {
  width: 34rpx;
  height: 34rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--glass-weak, rgba(255, 255, 255, 0.06));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.1));
  transition: all 0.3s ease;
}
.ac-snow.on {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.55);
  box-shadow: 0 0 12rpx rgba(var(--accent-rgb), 0.35);
}
.ac-snow-i {
  width: 18rpx;
  height: 18rpx;
  filter: var(--icon-filter, brightness(0) invert(1));
  opacity: 0.6;
  transition: all 0.3s ease;
}
.ac-snow.on .ac-snow-i {
  opacity: 1;
  filter: var(--icon-filter, brightness(0) invert(1)) drop-shadow(0 0 6rpx rgba(var(--accent-rgb), 0.8));
}
.ac-title {
  font-size: 25rpx;
  font-weight: 600;
  color: var(--text, #ffffff);
  letter-spacing: 0.5rpx;
  text-shadow: var(--sticker-text, none);
}
/* 空调总开关: 圆形电源键(原为小胶囊) —— 关闭=暗底灰环, 开启=绿色渐变+光晕 */
.ac-toggle {
  width: 68rpx;
  height: 68rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  background: var(--glass-strong, rgba(255, 255, 255, 0.10));
  border: 1rpx solid var(--line-strong, rgba(255, 255, 255, 0.16));
  transition: background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease, transform 0.12s ease;
}
.ac-toggle:active { transform: scale(0.92); }
.ac-toggle.on {
  background: linear-gradient(145deg, rgba(var(--ok-rgb), 0.95), rgba(var(--ok-rgb), 0.62));
  border-color: rgba(var(--ok-rgb), 0.9);
  box-shadow: 0 0 18rpx rgba(var(--ok-rgb), 0.55), inset 0 0 10rpx rgba(255, 255, 255, 0.22);
}
.ac-toggle.locked {
  opacity: 0.35;
  pointer-events: none;
}
/* 电源符号: 顶部开口的圆环 + 竖线 */
.act-ring {
  width: 30rpx;
  height: 30rpx;
  border-radius: 50%;
  border: 3rpx solid var(--text-dim, rgba(233, 237, 243, 0.45));
  border-top-color: transparent;
  position: relative;
  transition: border-color 0.25s ease;
}
.act-bar {
  position: absolute;
  left: 50%;
  top: -5rpx;
  width: 3rpx;
  height: 16rpx;
  margin-left: -1.5rpx;
  border-radius: 2rpx;
  background: var(--text-dim, rgba(233, 237, 243, 0.45));
  transition: background 0.25s ease;
}
.ac-toggle.on .act-ring { border-color: #fff; border-top-color: transparent; }
.ac-toggle.on .act-bar { background: #fff; }

/* 空调一级直控: 温度行 + 两行四组 */
.ac-head-r {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.ac-badge {
  font-size: 15rpx;
  padding: 3rpx 8rpx;
  border-radius: var(--pill-radius, 999rpx);
  color: var(--text-muted, rgba(233, 237, 243, 0.55));
  background: var(--glass-weak, rgba(255, 255, 255, 0.05));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.08));
}
.ac-badge.on {
  color: var(--ok);
  border-color: rgba(var(--ok-rgb), 0.5);
  background: rgba(var(--ok-rgb), 0.14);
}
.ac-badge.boot {
  color: #f0b45a;
  border-color: rgba(240, 180, 90, 0.35);
  background: rgba(240, 180, 90, 0.12);
}

/* 左右分栏: 左=只读读数, 右=控制键(行高随卡片高度伸缩, 不写死) */
.ac-split {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 10rpx;
  margin-top: 6rpx;
}
.ac-fb {
  width: 188rpx;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0;
  padding: 6rpx 8rpx;
  box-sizing: border-box;
  border-radius: 14rpx;
  background: var(--glass-weak, rgba(255, 255, 255, 0.045));
  border: 1rpx solid var(--line-weak, rgba(255, 255, 255, 0.06));
}
.ac-fb-temp {
  flex: 2;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2rpx;
}
/* 风量 + A/C 并排一行, 占左栏下方 1/3 高度 */
.ac-fb-bot {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
}
.ac-t-num {
  font-size: 64rpx;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.5rpx;
  color: var(--text, #ffffff);
  text-shadow: 0 2rpx 12rpx rgba(var(--accent-rgb), 0.35);
}
.ac-t-unit {
  font-size: 18rpx;
  color: var(--text-muted, rgba(233, 237, 243, 0.6));
}
.ac-fb-lv {
  font-size: 26rpx;
  font-weight: 700;
  line-height: 1;
  color: var(--text-soft, rgba(233, 237, 243, 0.9));
}
.ac-fb-lv.auto { font-size: 18rpx; letter-spacing: 1rpx; color: var(--accent); }
/* A/C 只做状态反馈: 开着才显示, 关着不显示(占位保留, 切换时不跳) */
.ac-fb-ac {
  font-size: 15rpx;
  line-height: 1;
  letter-spacing: 1rpx;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  color: var(--ok);
  background: rgba(var(--ok-rgb), 0.16);
  border: 1rpx solid rgba(var(--ok-rgb), 0.45);
  opacity: 0;
  transition: opacity 0.2s ease;
}
.ac-fb-ac.on { opacity: 1; }

/* 右栏: 3 行控制键 */
.ac-ctl {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5rpx;
}
.ac-c-row {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 6rpx;
}
.ac-c-grp {
  flex: 1;
  min-width: 0;
  display: flex;
  gap: 5rpx;
}
.ac-key {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12rpx;
  background: var(--glass, rgba(255, 255, 255, 0.06));
  border: var(--btn-line, 1rpx solid var(--line, rgba(255, 255, 255, 0.1)));
  transition: background 0.15s ease, transform 0.1s ease;
}
.ac-key:active { transform: scale(0.94); background: var(--glass-strong, rgba(255, 255, 255, 0.13)); }
.ac-key.disabled { opacity: 0.3; pointer-events: none; }
.ac-key.on {
  background: var(--accent-grad, var(--accent));
  border-color: rgba(var(--accent-rgb), 0.6);
  box-shadow: 0 2rpx 10rpx rgba(var(--accent-rgb), 0.3);
}
.ac-key-s {
  font-size: 40rpx;
  font-weight: 600;
  line-height: 1;
  color: var(--text, #ffffff);
}
.ac-key-t {
  font-size: 22rpx;
  font-weight: 600;
  color: var(--text-soft, rgba(233, 237, 243, 0.9));
}
.ac-key.on .ac-key-s,
.ac-key.on .ac-key-t { color: var(--on-accent, #0b0f14); }
/* AUTO 循环按下时的一闪(accent 色), 与"已生效"(on)区分 */
.ac-key.acc {
  background: rgba(var(--accent-rgb), 0.22);
  border-color: rgba(var(--accent-rgb), 0.6);
  box-shadow: 0 0 12rpx rgba(var(--accent-rgb), 0.3);
}
.ac-more {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4rpx;
  margin-top: 8rpx;
  padding: 12rpx 4rpx 2rpx;
  border-top: 1rpx solid rgba(255, 255, 255, 0.06);
}
.ac-more:active { opacity: 0.7; }
.ac-more.disabled { opacity: 0.35; pointer-events: none; }
.ac-more-t {
  font-size: 22rpx;
  color: var(--text-muted, rgba(233, 237, 243, 0.6));
}
.ac-more-arrow {
  font-size: 24rpx;
  line-height: 1;
  color: var(--text-dim, rgba(233, 237, 243, 0.45));
}

/* ============ 空调详细控制(居中弹窗) ============ */
.ac-dlg-mask {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--mask, rgba(4, 7, 18, 0.68));
  backdrop-filter: blur(14rpx);
  animation: dlg-fade 0.18s ease-out;
}
@keyframes dlg-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
.ac-dlg {
  width: 650rpx;
  padding: 26rpx 30rpx 24rpx;
  box-sizing: border-box;
  border-radius: var(--card-radius, 32rpx);
  background: linear-gradient(170deg, var(--card) 0%, var(--bg-solid) 100%);
  border: var(--btn-line, 1rpx solid rgba(255, 255, 255, 0.08));
  box-shadow: 0 30rpx 80rpx rgba(0, 0, 0, 0.45);
  animation: dlg-pop 0.24s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}
@keyframes dlg-pop {
  from { opacity: 0; transform: scale(0.92); }
  to { opacity: 1; transform: scale(1); }
}
.ad-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 6rpx;
}
.ad-title-row {
  display: flex;
  align-items: center;
  gap: 10rpx;
}
.ad-badge {
  width: 42rpx;
  height: 42rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--glass-weak, rgba(255, 255, 255, 0.06));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.1));
  transition: all 0.3s ease;
}
.ad-badge.on {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.6);
  box-shadow: 0 0 14rpx rgba(var(--accent-rgb), 0.4);
}
.ad-ico {
  font-size: 24rpx;
  line-height: 1;
  color: var(--text-dim, rgba(233, 237, 243, 0.45));
  transition: all 0.3s ease;
}
.ad-badge.on .ad-ico {
  color: var(--accent);
  text-shadow: 0 0 10rpx rgba(var(--accent-rgb), 0.8);
}
.ad-title {
  font-size: 30rpx;
  font-weight: 600;
  letter-spacing: 1rpx;
  color: var(--text, #e9edf3);
}
.ad-close {
  width: 48rpx;
  height: 48rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--glass-weak, rgba(255, 255, 255, 0.05));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.08));
}
.ad-close-t {
  font-size: 20rpx;
  color: var(--text-muted, rgba(233, 237, 243, 0.55));
}

/* ===== 左右分栏: 左=只读反馈, 右=控制 ===== */
.ad-body {
  display: flex;
  align-items: stretch;
  gap: 18rpx;
  margin-top: 10rpx;
}

/* 左栏: 只读读数(不挂任何点击事件) */
.ad-fb {
  width: 224rpx;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 14rpx 14rpx 10rpx;
  border-radius: 22rpx;
  background: var(--glass-weak, rgba(255, 255, 255, 0.045));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.08));
}
.ad-fb-temp {
  flex: 2;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2rpx;
}
.ad-fb-num {
  font-size: 74rpx;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -1rpx;
  color: var(--text, #ffffff);
  text-shadow: 0 2rpx 12rpx rgba(var(--accent-rgb), 0.35);
}
.ad-fb-unit {
  font-size: 20rpx;
  color: var(--text-muted, rgba(233, 237, 243, 0.6));
}
/* 下方 1/3: 风量 / 出风 读数 + A-C 状态(开启才显示) */
.ad-fb-bot {
  flex: 1;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
}
.ad-fb-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6rpx 0;
  border-top: 1rpx solid rgba(255, 255, 255, 0.05);
}
.ad-fb-row:first-child { border-top: none; }
.ad-fb-lb {
  font-size: 19rpx;
  color: var(--text-dim, rgba(233, 237, 243, 0.45));
}
.ad-fb-val {
  font-size: 22rpx;
  font-weight: 600;
  color: var(--text-soft, rgba(233, 237, 243, 0.9));
}
.ad-fb-val.on { color: var(--ok); }
.ad-fb-val.auto { font-size: 19rpx; color: var(--accent); }
/* A/C 只做状态反馈: 开着才显示, 关着不显示(占位保留, 切换不跳) */
.ad-fb-ac {
  font-size: 15rpx;
  line-height: 1;
  letter-spacing: 1rpx;
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  color: var(--ok);
  background: rgba(var(--ok-rgb), 0.16);
  border: 1rpx solid rgba(var(--ok-rgb), 0.45);
  opacity: 0;
  transition: opacity 0.2s ease;
}
.ad-fb-ac.on { opacity: 1; }

/* 右栏: 控制键(一行一组) */
.ad-ctl {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.ad-c-row {
  flex: 1;
  min-height: 62rpx;
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.ad-c-lb {
  width: 46rpx;
  flex-shrink: 0;
  font-size: 19rpx;
  letter-spacing: 0.5rpx;
  color: var(--text-dim, rgba(233, 237, 243, 0.45));
}
.ad-c-grp {
  flex: 1;
  min-width: 0;
  display: flex;
  gap: 8rpx;
}
.ad-key {
  flex: 1;
  min-width: 0;
  min-height: 62rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 16rpx;
  background: var(--glass, rgba(255, 255, 255, 0.06));
  border: var(--btn-line, 1rpx solid var(--line, rgba(255, 255, 255, 0.1)));
  transition: background 0.15s ease, transform 0.1s ease;
}
.ad-key:active { transform: scale(0.94); background: var(--glass-strong, rgba(255, 255, 255, 0.13)); }
.ad-key.disabled { opacity: 0.3; pointer-events: none; }
.ad-key.on {
  background: var(--accent-grad, var(--accent));
  border-color: rgba(var(--accent-rgb), 0.6);
  box-shadow: 0 4rpx 14rpx rgba(var(--accent-rgb), 0.32);
}
.ad-key-s {
  font-size: 32rpx;
  font-weight: 600;
  line-height: 1;
  color: var(--text, #ffffff);
}
.ad-key-t {
  font-size: 21rpx;
  font-weight: 600;
  color: var(--text-soft, rgba(233, 237, 243, 0.9));
}
.ad-key.on .ad-key-t,
.ad-key.on .ad-key-s { color: var(--on-accent, #0b0f14); }
.ad-desc {
  display: block;
  margin-top: 18rpx;
  text-align: center;
  font-size: 20rpx;
  color: var(--text-dim, rgba(233, 237, 243, 0.4));
}

/* ============ 底部菜单 ============ */
.foot {
  position: relative;
  z-index: 1;
  flex: 6.3;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  justify-content: space-between;
}
.foot-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10rpx 12rpx;
  background: var(--glass-grad, linear-gradient(160deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.02) 100%));
  border: var(--btn-line, 1rpx solid var(--line-weak, rgba(255, 255, 255, 0.06)));
  border-radius: var(--btn-radius-sm, 18rpx);
  box-shadow: var(--btn-shadow, var(--card-shadow, none));
  box-sizing: border-box;
  transition: all 0.15s ease;
  flex: 1;
  min-height: 0;
}
.foot-row:active { transform: scale(0.98); background: var(--glass-hi, rgba(255, 255, 255, 0.08)); }
.fi-dot {
  width: 8rpx;
  height: 8rpx;
  border-radius: 50%;
  margin-right: 8rpx;
  flex-shrink: 0;
}
.dot-blue { background: var(--accent); box-shadow: 0 0 8rpx rgba(var(--accent-rgb), 0.6); }
.dot-purple { background: var(--accent2); box-shadow: 0 0 8rpx rgba(var(--accent2-rgb), 0.6); }
.fi-t {
  flex: 1;
  font-size: 20rpx;
  font-weight: 500;
  letter-spacing: 0.3rpx;
  color: var(--text-soft, rgba(233, 237, 243, 0.88));
}
.fi-arrow {
  font-size: 24rpx;
  color: var(--text-dim, rgba(255, 255, 255, 0.35));
}

/* ============ 单圆点开关(复用旧的, 微调) ============ */
.dot-switch {
  width: 30rpx;
  height: 30rpx;
  border-radius: 50%;
  background: var(--glass-strong, rgba(255, 255, 255, 0.12));
  border: 1rpx solid var(--line-strong, rgba(255, 255, 255, 0.18));
  transition: all 0.2s ease;
  flex-shrink: 0;
}
.dot-switch.on {
  background: var(--accent);
  border-color: transparent;
  box-shadow: 0 0 12rpx rgba(var(--accent-rgb), 0.75);
}

/* 底部安全区已并入 .app 的 padding-bottom, 这里不再占位 */
.bottom-safe { flex: none; height: 0; }

/* ============ 二次确认弹窗 ============ */
.modal-mask {
  position: fixed;
  z-index: 9999;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--mask, rgba(4, 7, 18, 0.68));
  backdrop-filter: blur(12rpx);
  animation: maskIn 0.18s ease-out;
}
.modal-card {
  width: 560rpx;
  padding: 44rpx 40rpx 32rpx;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  border-radius: var(--card-radius, 32rpx);
  background: linear-gradient(165deg, var(--card) 0%, var(--bg-solid) 100%);
  border: var(--btn-line, 1rpx solid var(--line, rgba(255, 255, 255, 0.08)));
  box-shadow: 0 30rpx 80rpx rgba(0, 0, 0, 0.55);
  animation: cardIn 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}
.modal-icon {
  width: 88rpx;
  height: 88rpx;
  margin-bottom: 24rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--accent), var(--accent2));
  box-shadow: 0 10rpx 30rpx rgba(var(--accent-rgb), 0.45);
}
.modal-icon-t {
  font-size: 44rpx;
  font-weight: 700;
  color: var(--on-accent, #ffffff);
  line-height: 1;
}
.modal-title {
  font-size: 32rpx;
  font-weight: 600;
  color: var(--text, #e9edf3);
  letter-spacing: 1rpx;
}
.modal-msg {
  margin-top: 14rpx;
  font-size: 26rpx;
  line-height: 1.5;
  color: var(--text-muted, rgba(233, 237, 243, 0.6));
  text-align: center;
}
.modal-actions {
  display: flex;
  width: 100%;
  gap: 20rpx;
  margin-top: 40rpx;
}
.modal-btn {
  flex: 1;
  height: 80rpx;
  line-height: 80rpx;
  text-align: center;
  border: var(--btn-line, 0);
  border-radius: var(--btn-radius, 22rpx);
  font-size: 28rpx;
  font-weight: 600;
  transition: transform 0.12s ease;
}
.modal-btn:active { transform: scale(0.97); }
.modal-btn.cancel {
  background: var(--glass-hi, rgba(255, 255, 255, 0.08));
  color: var(--text-muted, #9aa4b6);
}
.modal-btn.ok {
  color: var(--on-accent, #ffffff);
  background: linear-gradient(135deg, var(--accent), var(--accent2));
  box-shadow: 0 12rpx 30rpx rgba(var(--accent-rgb), 0.35);
}
@keyframes maskIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes cardIn {
  from { opacity: 0; transform: translateY(24rpx) scale(0.94); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

/* ============ 主题结构变体: 换的不只是颜色, 还有布局与按钮形态 ============ */

/* 赛博: 上下分层 + 直角描边按钮 + 居中的详细控制条 */
.theme-cyber .ac-head {
  border-bottom: 1rpx solid rgba(var(--accent-rgb), 0.25);
  padding-bottom: 10rpx;
}
.theme-cyber .ac-title { letter-spacing: 4rpx; }
.theme-cyber .ac-t-num {
  font-family: "Bahnschrift", "DIN Alternate", monospace;
  letter-spacing: 2rpx;
}
.theme-cyber .ac-key {
  border-radius: 0;
  background: transparent;
  border: 1rpx solid rgba(var(--accent-rgb), 0.4);
}
.theme-cyber .ac-key-t { letter-spacing: 3rpx; }
.theme-cyber .ac-more {
  justify-content: center;
  height: 50rpx;
  margin-top: 10rpx;
  border-radius: 0;
  border: 1rpx solid rgba(var(--accent-rgb), 0.3);
}
.theme-cyber .ac-more-arrow { display: none; }
.theme-cyber .foot-row { border-left: 4rpx solid rgba(var(--accent-rgb), 0.5); }
.theme-cyber .ad-key,
.theme-cyber .ad-fb { border-radius: 0; }
.theme-cyber .ad-c-lb { letter-spacing: 3rpx; }

/* 极光: 全部居中 + 超大温度 + 胶囊按钮横排 */
.theme-aurora .ac-t-num { font-size: 60rpx; font-weight: 600; }
.theme-aurora .ac-more {
  justify-content: center;
  height: 46rpx;
  margin-top: 8rpx;
  border-top: none;
  border-radius: 999rpx;
  background: var(--glass, rgba(255, 255, 255, 0.05));
}
.theme-aurora .ac-more-arrow { display: none; }

/* 熔岩: 厚按键 + 温度斜体 + 实心详细控制条 */
.theme-ember .ac-key {
  border-radius: 8rpx;
  background: var(--glass-strong, rgba(255, 255, 255, 0.12));
}
.theme-ember .ac-key-t { font-weight: 700; letter-spacing: 1rpx; }
.theme-ember .ac-t-num { font-style: italic; }
.theme-ember .ac-more {
  justify-content: center;
  height: 48rpx;
  margin-top: 8rpx;
  padding: 0 16rpx;
  border-top: none;
  border-radius: 10rpx;
  background: rgba(var(--accent-rgb), 0.16);
}
.theme-ember .ac-more-arrow { display: none; }

/* 渐变灰: 温度与按键之间加竖分隔线, 按键改成下划线式 */
.theme-graphite .ac-ctl {
  padding-left: 12rpx;
  border-left: 1rpx solid var(--line-strong, rgba(255, 255, 255, 0.18));
}
.theme-graphite .ac-key {
  border: none;
  border-radius: 0;
  border-bottom: 2rpx solid var(--line-strong, rgba(255, 255, 255, 0.18));
  background: transparent;
}
.theme-graphite .ac-key.on {
  background: transparent;
  border-bottom-color: var(--ok);
  box-shadow: none;
}
.theme-graphite .ac-key.on .ac-key-t,
.theme-graphite .ac-key.on .ac-key-s { color: var(--ok); }
.theme-graphite .ac-key-t {
  letter-spacing: 2rpx;
  color: var(--text-muted, rgba(233, 237, 243, 0.6));
}
.theme-graphite .ad-c-lb { letter-spacing: 2rpx; }

/* 皓白: 按键改成白底黑字, 轻量极简 */
.theme-snow .ac-key {
  background: rgba(255, 255, 255, 0.94);
  border-color: transparent;
}
.theme-snow .ac-key-t,
.theme-snow .ac-key-s { color: #16191f; }

/* 紫韵: 温度占满整宽, A/C / AUTO 变成并排大按钮 */
.theme-violet .ac-key { border-radius: 18rpx; }

/* ===== 更激进的主题形态: 面板位置 / 图标形状 / 开关样式 ===== */

/* 赛博: 二级改成底部通栏面板; 方角开关、菱形状态点; 右侧菜单改 2×2 网格 */
.theme-cyber .ac-dlg-mask { align-items: flex-end; }
.theme-cyber .ac-dlg {
  width: 100%;
  border-radius: 0;
  padding-bottom: calc(30rpx + env(safe-area-inset-bottom));
}
.theme-cyber .ac-snow,
.theme-cyber .ad-badge { border-radius: 0; }
.theme-cyber .ac-toggle,
.theme-cyber .act-ring,
.theme-cyber .ad-key { border-radius: 0; }
.theme-cyber .fi-dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 0;
  transform: rotate(45deg);
}
.theme-cyber .sd { border-radius: 0; }
.theme-cyber .foot {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-auto-rows: 1fr;
  gap: 10rpx;
}
.theme-cyber .foot-row { justify-content: flex-start; gap: 8rpx; }
.theme-cyber .fi-t { font-size: 24rpx; letter-spacing: 1rpx; }
.theme-cyber .fi-arrow { margin-left: auto; transform: skewX(-14deg); }

/* 极光: 大圆角底部抽屉 + 发光圆点 + 卡片顶部光晕 */
.theme-aurora .ac-dlg-mask { align-items: flex-end; }
.theme-aurora .ac-dlg {
  width: 100%;
  border-radius: 44rpx 44rpx 0 0;
  padding-bottom: calc(30rpx + env(safe-area-inset-bottom));
}
.theme-aurora .ac-card {
  background:
    radial-gradient(120% 80% at 85% 0%, rgba(var(--accent-rgb), 0.16), transparent 70%),
    var(--glass-grad, rgba(255, 255, 255, 0.05));
}
.theme-aurora .ad-key { box-shadow: 0 0 20rpx rgba(var(--accent-rgb), 0.22); }
.theme-aurora .fi-dot {
  width: 16rpx;
  height: 16rpx;
  box-shadow: 0 0 12rpx rgba(var(--accent-rgb), 0.6);
}

/* 熔岩: 面板加粗描边; 圆角按键改方一点; 状态点变方块 */
.theme-ember .ac-dlg { border: 2rpx solid rgba(var(--accent-rgb), 0.35); }
.theme-ember .ad-c-row { border-top: 2rpx solid rgba(var(--accent-rgb), 0.16); }
.theme-ember .ad-key { border-radius: 14rpx; }
.theme-ember .ac-snow { border-radius: 8rpx; }
.theme-ember .fi-dot {
  width: 14rpx;
  height: 14rpx;
  border-radius: 3rpx;
}

/* 渐变灰: 弹窗变宽表格化, 行内缩进; 状态点变短横条; 开关方一点 */
.theme-graphite .ac-dlg {
  width: 700rpx;
  border-radius: 0;
}
.theme-graphite .ad-c-row { padding: 0 16rpx; }
.theme-graphite .ac-snow,
.theme-graphite .ad-badge { border-radius: 2rpx; }
.theme-graphite .ac-toggle,
.theme-graphite .act-ring,
.theme-graphite .ad-key { border-radius: 3rpx; }
.theme-graphite .sd { border-radius: 3rpx; }
.theme-graphite .fi-dot {
  width: 22rpx;
  height: 4rpx;
  border-radius: 1rpx;
}

/* 皓白: 图标改成细描边圆环, 弹窗去掉彩色投影 */
.theme-snow .ac-snow,
.theme-snow .ad-badge {
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.35);
}
.theme-snow .fi-dot { box-shadow: 0 0 0 2rpx rgba(255, 255, 255, 0.55); }
.theme-snow .ac-dlg { box-shadow: 0 20rpx 60rpx rgba(0, 0, 0, 0.5); }

/* 紫韵: 贴纸风格加白描边图标 */
.theme-violet .fi-dot {
  width: 16rpx;
  height: 16rpx;
  box-shadow: 0 0 0 3rpx #ffffff;
}
.theme-violet .ac-snow,
.theme-violet .ad-badge { box-shadow: 0 0 0 3rpx #ffffff; }

/* ===== 第三轮: 各主题独立图标语言 + 面板/按钮形态 ===== */

/* 渐变灰: 图标变横条, 弹窗行做隔行底色(表格式) */
.theme-graphite .fi-dot,
.theme-ember .fi-dot,
.theme-aurora .fi-dot,
.theme-snow .fi-dot,
.theme-violet .fi-dot {
  width: 22rpx;
  height: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  box-shadow: none;
}
.theme-graphite .fi-dot::after { content: "▬"; font-size: 18rpx; line-height: 1; }
.theme-graphite .dot-blue::after { color: var(--accent); }
.theme-graphite .dot-purple::after { color: var(--accent2); }
.theme-graphite .ad-c-row:nth-child(even) { background: var(--glass-weak, rgba(255, 255, 255, 0.04)); }

/* 熔岩: 三角图标 + 斜切菜单键 */
.theme-ember .fi-dot::after { content: "▲"; font-size: 16rpx; line-height: 1; }
.theme-ember .dot-blue::after { color: var(--accent); }
.theme-ember .dot-purple::after { color: var(--accent2); }
.theme-ember .foot-row {
  clip-path: polygon(0 0, calc(100% - 14rpx) 0, 100% 14rpx, 100% 100%, 0 100%);
}

/* 极光: 发光圆环图标 + 抽屉拉手 + 圆形描边按键 */
.theme-aurora .fi-dot::after { content: "◉"; font-size: 18rpx; line-height: 1; }
.theme-aurora .dot-blue::after { color: var(--accent); text-shadow: 0 0 10rpx rgba(var(--accent-rgb), 0.8); }
.theme-aurora .dot-purple::after { color: var(--accent2); text-shadow: 0 0 10rpx rgba(var(--accent2-rgb), 0.8); }
.theme-aurora .ac-dlg::before {
  content: "";
  display: block;
  width: 80rpx;
  height: 8rpx;
  margin: 0 auto 14rpx;
  border-radius: 999rpx;
  background: var(--line-strong, rgba(255, 255, 255, 0.18));
}
.theme-aurora .ac-key {
  border-radius: 999rpx;
  background: transparent;
  border: 1rpx solid rgba(var(--accent-rgb), 0.35);
}
.theme-aurora .ac-key.on {
  background: rgba(var(--ok-rgb), 0.16);
  border-color: rgba(var(--ok-rgb), 0.55);
}

/* 皓白: 空心圆图标 + 幽灵描边按键 */
.theme-snow .fi-dot::after { content: "○"; font-size: 20rpx; line-height: 1; }
.theme-snow .dot-blue::after { color: var(--text-soft, rgba(233, 237, 243, 0.9)); }
.theme-snow .dot-purple::after { color: var(--text-muted, rgba(233, 237, 243, 0.6)); }
.theme-snow .ac-key {
  background: transparent;
  border: 1rpx solid rgba(255, 255, 255, 0.28);
}
.theme-snow .ac-key-t,
.theme-snow .ac-key-s { color: var(--text, #ffffff); }

/* 紫韵: 星形贴纸图标 */
.theme-violet .fi-dot::after { content: "✦"; font-size: 18rpx; line-height: 1; }
.theme-violet .dot-blue::after { color: var(--accent); text-shadow: 0 1rpx 0 #ffffff, 1rpx 0 0 #ffffff, -1rpx 0 0 #ffffff, 0 -1rpx 0 #ffffff; }
.theme-violet .dot-purple::after { color: var(--accent2); text-shadow: 0 1rpx 0 #ffffff, 1rpx 0 0 #ffffff, -1rpx 0 0 #ffffff, 0 -1rpx 0 #ffffff; }

/* 赛博: 底部抽屉加拉手, 温度数字与单位竖排, 菜单图标用菱形符号 */
.theme-cyber .ac-dlg::before {
  content: "";
  display: block;
  width: 80rpx;
  height: 6rpx;
  margin: 0 auto 14rpx;
  background: rgba(var(--accent-rgb), 0.45);
}
.theme-cyber .ac-fb-temp {
  flex-direction: column;
  align-items: flex-start;
  gap: 2rpx;
}
.theme-cyber .ac-t-unit { font-size: 18rpx; letter-spacing: 3rpx; }
.theme-cyber .fi-dot {
  width: 22rpx;
  height: 22rpx;
  background: transparent;
  box-shadow: none;
  border-radius: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.theme-cyber .fi-dot::after { content: "◈"; font-size: 16rpx; line-height: 1; }
.theme-cyber .dot-blue::after { color: var(--accent); }
.theme-cyber .dot-purple::after { color: var(--accent2); }
.theme-cyber .fi-dot { transform: none; }

/* 深邃黑: 图标改成细线方框, 保持冷静 */
.theme-obsidian .fi-dot {
  width: 16rpx;
  height: 16rpx;
  border-radius: 3rpx;
  background: transparent;
  box-shadow: inset 0 0 0 2rpx var(--line-strong, rgba(255, 255, 255, 0.18));
}
.theme-obsidian .dot-blue {
  box-shadow: inset 0 0 0 2rpx rgba(var(--accent-rgb), 0.8);
}
.theme-obsidian .dot-purple {
  box-shadow: inset 0 0 0 2rpx rgba(var(--accent2-rgb), 0.8);
}

/* ===== 第四轮: 功能键区按车企 APP 重排(锁车/解锁/启动/蓝牙 4 键) ===== */

/* 赛博: 四键横排成一条命令栏, 车图满幅直角 */
.theme-cyber .hero { border-radius: 0; }
.theme-cyber .hero-badge { border-radius: 0; }
.theme-cyber .grid {
  grid-template-columns: repeat(4, 1fr);
  grid-template-rows: 1fr;
  gap: 8rpx;
}
.theme-cyber .gcard {
  border-radius: 0;
  background: transparent;
  border: 1rpx solid rgba(var(--accent-rgb), 0.28);
  gap: 6rpx;
}
.theme-cyber .gcard.g-lock,
.theme-cyber .gcard.g-unlock,
.theme-cyber .gcard.g-engine,
.theme-cyber .gcard.g-ble { background: transparent; }
.theme-cyber .gicon {
  width: 36rpx;
  height: 36rpx;
  filter: brightness(0) invert(1) sepia(1) hue-rotate(120deg) saturate(3) brightness(1.05);
  opacity: 1;
}
.theme-cyber .glabel {
  font-size: 17rpx;
  letter-spacing: 1rpx;
  color: var(--text-muted);
}

/* 极光: 大圆角玻璃块 + 圆形图标底 */
.theme-aurora .hero { border-radius: 44rpx; }
.theme-aurora .gcard {
  border-radius: 40rpx;
  background: var(--glass-grad, rgba(255, 255, 255, 0.05));
  border: 1rpx solid rgba(var(--accent-rgb), 0.16);
  box-shadow: 0 10rpx 30rpx rgba(0, 0, 0, 0.25);
}
.theme-aurora .gicon { width: 42rpx; height: 42rpx; }

/* 熔岩(性能车风): 斜切块 + 暖色大图标 */
.theme-ember .gcard {
  border-radius: 0;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 18rpx), calc(100% - 18rpx) 100%, 0 100%);
  border: 2rpx solid rgba(var(--accent-rgb), 0.28);
}
.theme-ember .gicon {
  width: 52rpx;
  height: 52rpx;
  filter: brightness(0) invert(1) sepia(1) saturate(3) hue-rotate(-25deg) brightness(1.05);
}
.theme-ember .glabel { letter-spacing: 2rpx; font-weight: 700; }

/* 灰: 四块横向方块 + 冷灰线性图标 */
.theme-graphite .grid {
  grid-template-columns: repeat(4, 1fr);
  grid-template-rows: 1fr;
  gap: 8rpx;
}
.theme-graphite .gcard {
  border-radius: 4rpx;
  background: var(--glass-weak, rgba(255, 255, 255, 0.05));
  border: 1rpx solid var(--line, rgba(255, 255, 255, 0.1));
  gap: 6rpx;
}
.theme-graphite .gcard.g-lock,
.theme-graphite .gcard.g-unlock,
.theme-graphite .gcard.g-engine,
.theme-graphite .gcard.g-ble { background: var(--glass-weak, rgba(255, 255, 255, 0.05)); }
.theme-graphite .gicon {
  width: 34rpx;
  height: 34rpx;
  filter: brightness(0) invert(0.78);
}
.theme-graphite .glabel { font-size: 16rpx; letter-spacing: 2rpx; color: var(--text-muted); }

/* 白: 四键改成左图标右文字的行式按钮 */
.theme-snow .gcard {
  flex-direction: row;
  justify-content: flex-start;
  gap: 16rpx;
  padding: 0 28rpx;
  border-radius: 0;
  background: transparent;
  border: none;
  border-bottom: 1rpx solid var(--line, rgba(255, 255, 255, 0.12));
}
.theme-snow .gcard.g-lock,
.theme-snow .gcard.g-unlock,
.theme-snow .gcard.g-engine,
.theme-snow .gcard.g-ble { background: transparent; }
.theme-snow .gicon { width: 48rpx; height: 48rpx; }
.theme-snow .glabel { font-size: 25rpx; letter-spacing: 1rpx; }

/* 紫韵(贴纸风): 白描边 + 实心描边投影 */
.theme-violet .gcard {
  border: 4rpx solid #ffffff;
  box-shadow: 0 6rpx 0 rgba(91, 60, 120, 0.18), 0 12rpx 22rpx rgba(91, 60, 120, 0.14);
}

/* ===== 第五轮: 整页布局按品牌重排(深邃黑 / 紫韵 保持原样) ===== */

/* 赛博(Tesla): 车图最大, 四键压成一条命令条, 空调整宽在下, 四个菜单变底部文字导航 */
.theme-cyber .hero { flex: 4.3 1 0; }
.theme-cyber .grid {
  flex: 0.8 1 0;
  grid-template-columns: repeat(4, 1fr);
  grid-template-rows: 1fr;
  gap: 6rpx;
}
.theme-cyber .gcard {
  flex-direction: row;
  gap: 6rpx;
  padding: 0 8rpx;
}
.theme-cyber .gicon { width: 28rpx; height: 28rpx; }
.theme-cyber .glabel { font-size: 16rpx; }
.theme-cyber .ac-foot-row {
  flex: 3.1 1 0;
  flex-direction: column;
  gap: 8rpx;
}
.theme-cyber .ac-card {
  flex: 1 1 auto;
  padding: 10rpx 12rpx 8rpx;
}
.theme-cyber .ac-t-num { font-size: 64rpx; }
.theme-cyber .ac-head { padding-bottom: 8rpx; }
.theme-cyber .ac-more { height: 44rpx; margin-top: 8rpx; }
.theme-cyber .foot {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6rpx;
}
.theme-cyber .foot-row {
  justify-content: center;
  gap: 8rpx;
  min-height: 70rpx;
  padding: 10rpx 4rpx;
  border: none;
  border-top: 1rpx solid rgba(var(--accent-rgb), 0.3);
  border-radius: 0;
  background: transparent;
}
.theme-cyber .fi-arrow { display: none; }
.theme-cyber .fi-t { flex: 0 0 auto; font-size: 21rpx; letter-spacing: 1rpx; }
.theme-cyber .fi-dot { width: 20rpx; height: 20rpx; }

/* 全幅空调卡的三个主题(赛博/极光/皓白): 左读数放大、右控制收窄, 让大卡比例更协调 */
.theme-cyber .ac-fb,
.theme-aurora .ac-fb,
.theme-snow .ac-fb {
  width: 42%;
  padding: 8rpx 10rpx;
}
.theme-cyber .ac-t-num,
.theme-aurora .ac-t-num,
.theme-snow .ac-t-num { font-size: 76rpx; }
.theme-cyber .ac-fb-lv,
.theme-aurora .ac-fb-lv,
.theme-snow .ac-fb-lv { font-size: 30rpx; }
.theme-cyber .ac-fb-lv.auto,
.theme-aurora .ac-fb-lv.auto,
.theme-snow .ac-fb-lv.auto { font-size: 21rpx; }
.theme-cyber .ac-key-s,
.theme-aurora .ac-key-s,
.theme-snow .ac-key-s { font-size: 36rpx; }
.theme-cyber .ac-key-t,
.theme-aurora .ac-key-t,
.theme-snow .ac-key-t { font-size: 21rpx; }

/* 极光: 车图 → 空调卡 → 四个功能键 → 底部菜单(功能键与菜单对调) */
.theme-aurora .hero { order: 1; flex: 3.35 1 0; }
.theme-aurora .ac-foot-row { display: contents; }
.theme-aurora .ac-card {
  order: 2;
  flex: 3.1 1 0;
  margin-bottom: 8rpx;
}
.theme-aurora .grid {
  order: 3;
  flex: 1.75 1 0;
}
.theme-aurora .foot {
  order: 4;
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6rpx;
}
.theme-aurora .foot-row { justify-content: center; gap: 4rpx; }
.theme-aurora .fi-arrow { display: none; }
.theme-aurora .fi-t { flex: 0 0 auto; font-size: 18rpx; }

/* 熔岩(性能车): 上排锁车/解锁/启动三键, 蓝牙独占整行 */
.theme-ember .hero { flex: 4 1 0; }
.theme-ember .grid {
  flex: 2.05 1 0;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: 1.15fr 0.85fr;
}
.theme-ember .gcard {
  align-items: flex-start;
  justify-content: space-between;
  padding: 10rpx 14rpx;
}
.theme-ember .g-ble {
  grid-column: 1 / -1;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 14rpx;
}

/* 灰: 功能块改成左图标右文字的方形瓦片, 车图收窄 */
.theme-graphite .hero { flex: 3.9 1 0; }
.theme-graphite .grid { flex: 1.9 1 0; }
.theme-graphite .gcard {
  align-items: flex-start;
  justify-content: space-between;
  padding: 14rpx 18rpx;
}

/* 白: 车图 → 空调 → 竖排功能清单 → 底部窄导航 */
.theme-snow .hero { flex: 4.2 1 0; }
.theme-snow .ac-foot-row {
  flex: 2.5 1 0;
  flex-direction: column;
  gap: 8rpx;
}
.theme-snow .ac-card { flex: 1 1 auto; }
.theme-snow .grid {
  order: 3;
  flex: 3.4 1 0;
  grid-template-columns: 1fr;
  grid-template-rows: repeat(4, 1fr);
  gap: 0;
}
.theme-snow .foot {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6rpx;
}
.theme-snow .foot-row { justify-content: center; padding: 6rpx 4rpx; }
.theme-snow .fi-arrow { display: none; }
.theme-snow .fi-t { flex: 0 0 auto; font-size: 18rpx; }
</style>
