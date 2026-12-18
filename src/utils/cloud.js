// utils/cloud.js
// EMQX Serverless MQTT 直连(WSS 8084/mqtt)
//   · APP 用 appXX 账号登录 Broker, 订阅 car/<dev>/status|online|ack, 发布 car/<dev>/cmd
//   · 设备状态变化才发 retain status → APP 收到即刷新
//   · 设备在线状态来自 car/<dev>/online: 上线 retain "1", 掉线/断电 LWT 代发 "0"
//   · 只有当前页面可见时才保持连接(index.vue onShow 连 / onHide client.end(true)),
//     避免后台常连消耗免费额度(100 万连接分钟/月)
//   · currentDev 字段: { host, port, dev, appUser, appPass, shareUser, sharePass, bleKey, isShare, alias, ownerToken, claimPending, shareRevokePending, addedAt }
import mqtt from "@/utils/mqtt.min.js";

let client = null;
let clientKey = "";
let connected = false;
let handlers = {};
let seq = 0;
const pendingAcks = new Map();

const DEFAULT_WSS_PORT = 8084;

function createUniWebsocket(url, protocols) {
  const proto = (protocols && protocols.length) ? protocols : ["mqtt"];
  const ws = {
    CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3,
    readyState: 0, binaryType: "arraybuffer", bufferedAmount: 0,
    onopen: null, onclose: null, onerror: null, onmessage: null
  };
  let task = null;
  const fire = (name, ev) => {
    const fn = ws["on" + name];
    if (typeof fn === "function") {
      try { fn.call(ws, ev); } catch (e) {}
    }
  };
  ws.send = function(data) {
    if (!task || ws.readyState !== 1) throw new Error("websocket not open");
    let payload = data;
    if (ArrayBuffer.isView(data)) payload = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
    task.send({
      data: payload,
      success() {},
      fail(err) { fire("error", err || { message: "send fail" }); }
    });
  };
  ws.close = function() {
    if (ws.readyState >= 2) return;
    ws.readyState = 2;
    if (!task) {
      ws.readyState = 3;
      fire("close", { code: 1006, reason: "", wasClean: false });
      return;
    }
    task.close({
      code: 1000, reason: "",
      success() {},
      fail() { ws.readyState = 3; fire("close", { code: 1006, reason: "", wasClean: false }); }
    });
  };
  try {
    task = uni.connectSocket({
      url: url,
      protocols: proto,
      success() {},
      fail(err) {
        ws.readyState = 3;
        fire("error", err || { message: "connect fail" });
        fire("close", { code: 1006, reason: "", wasClean: false });
      }
    });
    task.onOpen((res) => { ws.readyState = 1; fire("open", res || { type: "open" }); });
    task.onMessage((res) => {
      let d = res ? res.data : null;
      if (d && typeof d === "object" && d.data !== undefined && !(d instanceof ArrayBuffer) && !ArrayBuffer.isView(d)) d = d.data;
      fire("message", { data: d, type: "message" });
    });
    task.onError((err) => { fire("error", err || { message: "websocket error" }); });
    task.onClose((res) => {
      ws.readyState = 3;
      fire("close", res || { code: 1006, reason: "", wasClean: false });
    });
  } catch (e) {
    ws.readyState = 3;
    setTimeout(() => {
      fire("error", e);
      fire("close", { code: 1006, reason: "", wasClean: false });
    }, 0);
  }
  return ws;
}

function buildMqttOptions(opts) {
  const o = Object.assign({ forceNativeWebSocket: true }, opts || {});
  const isApp = typeof plus !== "undefined" || typeof window === "undefined";
  if (isApp && typeof uni !== "undefined" && typeof uni.connectSocket === "function") {
    o.createWebsocket = createUniWebsocket;
  }
  return o;
}


function devKeyOf(p) {
  return p ? [p.host || "", p.port || DEFAULT_WSS_PORT, p.dev || ""].join("|") : "";
}
function topicOf(p, suffix) {
  return "car/" + p.dev + "/" + suffix;
}
export function buildWssUrl(p) {
  const port = p.port || DEFAULT_WSS_PORT;
  return "wss://" + p.host + ":" + port + "/mqtt";
}
function parseJson(txt) {
  try { return JSON.parse(txt); } catch (e) { return null; }
}

// ---------- 绑定码解析辅助 ----------
// 绑定码格式(主码): {"v":2,"h":"<部署域名>","p":8084,"d":"car01","a":"app01","k":"<app密码>","sa":"app01s","sk":"<共享密码>","b":"<BLE密钥>"}
// 共享码: 同格式但没有 sa/sk; p/b 可省略; 字符串同时兼容 base64 编码
const HOST_RE = /^[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/;
const DEV_RE = /^[A-Za-z0-9_-]{1,32}$/;
function normalizeBindObj(o) {
  if (!o || typeof o !== "object") return null;
  const host = String(o.h == null ? "" : o.h).trim();
  const dev = String(o.d == null ? "" : o.d).trim();
  const appUser = String(o.a == null ? "" : o.a).trim();
  const appPass = String(o.k == null ? "" : o.k);
  if (!host || !dev || !appUser || !appPass) return null;
  if (!HOST_RE.test(host) || host.indexOf("..") >= 0 || host.length > 253) return null;
  if (!DEV_RE.test(dev)) return null;
  let port = DEFAULT_WSS_PORT;
  if (o.p !== undefined && o.p !== null && o.p !== "") {
    port = Number(o.p);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  }
  const out = Object.assign({}, o, { h: host, p: port, d: dev, a: appUser, k: appPass });
  if (o.sa != null) out.sa = String(o.sa).trim();
  if (o.sk != null) out.sk = String(o.sk);
  if (o.b != null) out.b = String(o.b).trim();
  return out;
}
export function parseBindCode(raw) {
  if (!raw) return null;
  let json = String(raw).trim();
  try {
    const obj = normalizeBindObj(JSON.parse(json));
    if (obj) return obj;
  } catch (e) { /* 再试 base64 */ }
  try {
    const bytes = b64Decode(json);
    let text = "";
    for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
    const obj = normalizeBindObj(JSON.parse(text));
    if (obj) return obj;
  } catch (e2) { /* fallthrough */ }
  return null;
}

// ---------- 主连接(首页可见期间保持) ----------
export function mqttConnect(params, h) {
  handlers = h || {};
  if (!params || !params.host || !params.dev || !params.appUser) return false;
  const key = devKeyOf(params);
  if (client && clientKey === key) {
    if (connected && handlers.onConnect) handlers.onConnect();
    return true;
  }
  mqttDisconnect();
  clientKey = key;
  connected = false;

  // 每台手机随机 clientId(不再依赖固定 clientId 互踢, 归属以设备端 ownerToken 校验为准;
//   这样旧手机重新连上时不会把当前手机踢下线, 只会收到状态指纹不匹配后自己解绑)
  const cid = "app_" + params.dev + "_" + (params.isShare ? "s_" : "m_") + Math.random().toString(36).slice(2, 8);
  const c = mqtt.connect(buildWssUrl(params), buildMqttOptions({
    clientId: cid,
    username: params.appUser,
    password: params.appPass || "",
    clean: true,
    keepalive: 60,
    reconnectPeriod: 5000,
    connectTimeout: 10000,
    protocolVersion: 5,
    resubscribe: true
  }));
  client = c;

  c.on("connect", () => {
    if (client !== c) return;
    connected = true;
    c.subscribe(
      [topicOf(params, "status"), topicOf(params, "online"), topicOf(params, "ack")],
      { qos: 1 },
      (err) => {
        if (err) console.warn("[MQTT] subscribe err", err);
        if (client !== c) return;
        if (handlers.onConnect) handlers.onConnect();
        // 请求设备回一帧全量状态(顺便唤醒 CAN 读最新空调/锁车状态)
        publishCmd(params, { sync: true }, true);
      }
    );
  });
  c.on("message", (topic, payload) => {
    if (client !== c) return;
    const txt = payload ? payload.toString() : "";
    if (topic === topicOf(params, "status")) {
      const obj = parseJson(txt);
      if (obj && typeof obj === "object" && handlers.onStatus) handlers.onStatus(obj);
    } else if (topic === topicOf(params, "online")) {
      if (handlers.onOnline) handlers.onOnline(txt === "1" || txt === "true");
    } else if (topic === topicOf(params, "ack")) {
      const obj = parseJson(txt);
      if (obj && pendingAcks.has(obj.id)) {
        const fn = pendingAcks.get(obj.id);
        pendingAcks.delete(obj.id);
        fn(Number(obj.code) || 0);
      }
      if (obj && handlers.onAck) handlers.onAck(obj);
    }
  });
  c.on("disconnect", (pkt) => {
    if (client !== c) return;
    const rc = pkt && pkt.reasonCode;
    if (rc === 142) {   // 0x8E Session taken over: 被另一台手机的同 clientId 顶下线
      connected = false;
      try { c.options.reconnectPeriod = 0; } catch (e) { /* ignore */ }
      try { c.end(true); } catch (e) { /* ignore */ }
      if (handlers.onKicked) handlers.onKicked();
    }
  });
  c.on("close", () => {
    if (client !== c) return;
    const was = connected;
    connected = false;
    if (was && handlers.onDisconnect) handlers.onDisconnect();
  });
  c.on("error", (err) => {
    console.warn("[MQTT] error", err && (err.message || err));
    if (handlers.onError) handlers.onError(err);
  });
  return true;
}

// ---------- 绑定归属令牌 ----------
// 每台手机每次扫码绑定生成一个随机 ownerToken, 保存到 currentDev;
// 扫码绑定后向设备发 owner_claim; 设备保存并在 status 中回 own_m/own_s 指纹(不暴露原文);
// 旧手机会按指纹不匹配自动解绑且不允许再发命令 —— 即使旧手机被顶掉时离线, 下次打开也抢不回控制权
export function ownerFp(tok) {
  if (!tok) return "";
  const s = String(tok);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) + s.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, "0");
}
export function genOwnerToken() {
  const chars = "0123456789abcdef";
  let t = Date.now().toString(16);
  while (t.length < 24) t += chars[Math.floor(Math.random() * 16)];
  return t.slice(0, 24);
}

// 清除本机绑定(解除绑定 / 被同账号另一台手机顶下线时调用):
// 删 currentDev 与 devices 列表中的同车记录, 同时清共享开关与蓝牙缓存
export function clearBindingStorage() {
  let d = {};
  try { d = uni.getStorageSync("currentDev") || {}; } catch (e) { d = {}; }
  const oldId = uni.getStorageSync("bleAutoDeviceId");
  try { uni.removeStorageSync("currentDev"); } catch (e) {}
  if (d && d.dev) {
    try {
      const devices = uni.getStorageSync("devices") || [];
      if (Array.isArray(devices)) {
        uni.setStorageSync("devices", devices.filter(x => !(x && x.dev === d.dev && x.host === d.host)));
      }
    } catch (e) {}
  }
  ["shareOn", "shareOnDev", "bleToken", "bleAuto", "bleAutoDeviceId"].forEach((k) => {
    try { uni.removeStorageSync(k); } catch (e) {}
  });
  if (oldId) {
    try { uni.closeBLEConnection({ deviceId: oldId, success() {}, fail() {} }); } catch (e) {}
  }
}

export function mqttIsConnected() {
  return !!client && connected;
}

export function mqttDisconnect() {
  if (client) {
    try { client.end(true); } catch (e) { /* ignore */ }
  }
  client = null;
  clientKey = "";
  connected = false;
  Array.from(pendingAcks.entries()).forEach(([k, fn]) => {
    pendingAcks.delete(k);
    try { fn(0); } catch (e) {}
  });
}

// 下发指令: 加唯一 id(固件幂等去重), QoS1; resolve(true) = 已交给 broker(PUBACK), 不代表车已执行
export function publishCmd(params, payload, silent) {
  return new Promise((resolve) => {
    const c = client;
    if (!c || !connected || clientKey !== devKeyOf(params)) {
      if (!silent) console.warn("[MQTT] publish while disconnected");
      resolve(false);
      return;
    }
    const msg = Object.assign(
      { role: params.isShare ? "share" : "main", owner: params.ownerToken || "" },
      payload,
      { id: "c" + Date.now() + "_" + (++seq) }
    );
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(tm);
      resolve(ok);
    };
    const tm = setTimeout(() => finish(false), 4000);
    try {
      c.publish(topicOf(params, "cmd"), JSON.stringify(msg), { qos: 1, retain: false }, (err) => finish(!err));
    } catch (e) {
      finish(false);
    }
  });
}

// 下发指令并等待设备 ack(用于需要确认设备已执行的命令, 如关闭共享/清除共享归属):
// resolve({ok, code, offline?, timeout?, error?}); code=200 表示设备已受理, 403 表示归属校验失败
export function publishCmdAck(params, payload, timeoutMs) {
  return new Promise((resolve) => {
    const c = client;
    if (!c || !connected || clientKey !== devKeyOf(params)) {
      resolve({ ok: false, code: 0, offline: true });
      return;
    }
    const id = "c" + Date.now() + "_" + (++seq);
    const msg = Object.assign(
      { role: params.isShare ? "share" : "main", owner: params.ownerToken || "" },
      payload,
      { id }
    );
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      pendingAcks.delete(id);
      resolve(res);
    };
    const timer = setTimeout(() => finish({ ok: false, code: 0, timeout: true }), timeoutMs || 5000);
    pendingAcks.set(id, (code) => finish({ ok: code === 200, code }));
    try {
      c.publish(topicOf(params, "cmd"), JSON.stringify(msg), { qos: 1, retain: false }, (err) => {
        if (err) finish({ ok: false, code: 0, error: String((err && err.message) || err) });
      });
    } catch (e) {
      finish({ ok: false, code: 0, error: String(e) });
    }
  });
}

// ---------- 临时连接(绑定校验 / 设置页 reboot): 用完立即断开, 只占几秒连接分钟 ----------
function tempSession(params, payload, waitMs) {
  return new Promise((resolve) => {
    const result = { authOk: false, online: false, onlineKnown: false, ok: false, published: false, code: 0, reason: "" };
let finished = false;
    let tm = null;
    let grace = null;
    let c = null;
    let pendingId = "";
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(tm);
      clearTimeout(grace);
      if (c) { try { c.end(true); } catch (e) { /* ignore */ } }
      resolve(result);
    };
    try {
      c = mqtt.connect(buildWssUrl(params), buildMqttOptions({
        clientId: "app_" + params.dev + "_t" + Math.random().toString(36).slice(2, 7),
        username: params.appUser,
        password: params.appPass || "",
        clean: true,
        keepalive: 60,
        reconnectPeriod: 0,
        connectTimeout: 8000,
        protocolVersion: 4
      }));
    } catch (e) {
      result.reason = String(e);
      finish();
      return;
    }
    c.on("connect", () => {
      result.authOk = true;
      c.subscribe([topicOf(params, "online"), topicOf(params, "ack")], { qos: 1 }, () => {
        grace = setTimeout(() => {
          if (payload && result.online) {
            pendingId = "t" + Date.now();
            const msg = Object.assign(
              { role: params.isShare ? "share" : "main", owner: params.ownerToken || "" },
              payload,
              { id: pendingId }
            );
            c.publish(topicOf(params, "cmd"), JSON.stringify(msg), { qos: 1, retain: false }, (err) => {
              result.published = !err;
              if (finished) return;
              if (err) {
                result.ok = false;
                result.reason = "发布失败";
                finish();
                return;
              }
              result.ok = true;
              // 等设备 ack(200/403) 确认; 若超时未回则按已发布处理(兼容旧固件/重启抖动)
              setTimeout(finish, 2500);
            });
          } else {
            result.ok = false;
            finish();
          }
        }, waitMs || 900);
      });
    });
    c.on("message", (topic, p) => {
      if (topic === topicOf(params, "online")) {
        result.onlineKnown = true;
        result.online = p.toString() === "1";
      } else if (topic === topicOf(params, "ack")) {
        const obj = parseJson(p ? p.toString() : "");
        if (obj && pendingId && obj.id === pendingId && obj.code !== undefined) {
          result.code = Number(obj.code) || 0;
          if (result.code === 200) {
            result.ok = true;
            finish();
          } else {
            result.ok = false;
            result.reason = result.code === 403 ? "设备拒绝：绑定归属校验失败，请重新扫码" : ("设备返回错误 code=" + result.code);
            finish();
          }
        }
      }
    });
    c.on("error", (e) => {
      if (!result.authOk) {
        result.reason = String((e && (e.message || e)) || "connect error");
        finish();
      }
    });
    c.on("close", () => {
      if (!result.authOk) {
        if (!result.reason) result.reason = "连接被拒绝(账号或密码不对)";
        finish();
      }
    });
    tm = setTimeout(finish, 10000);
  });
}

// 绑定校验: 用 appXX 账号试连一次, 返回 { authOk, online, onlineKnown }
export function probeAppLogin(params) {
  return tempSession(params, null, 900);
}

// 临时连接下发(设置页 reboot): 先读 retained online, 在线才发, 返回 { ok, authOk, online }
export function sendCmdTemp(params, payload) {
  return tempSession(params, payload, 900);
}

// ---------- base64(绑定码兼容) ----------
const B64C = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function b64Encode(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += B64C[a >> 2];
    out += B64C[((a & 3) << 4) | ((b || 0) >> 4)];
    out += b === undefined ? "=" : B64C[((b & 15) << 2) | ((c || 0) >> 6)];
    out += c === undefined ? "=" : B64C[c & 63];
  }
  return out;
}
export function b64Decode(str) {
  const s = String(str).replace(/[^A-Za-z0-9+/=]/g, "");
  const bytes = [];
  for (let i = 0; i < s.length; i += 4) {
    const e1 = B64C.indexOf(s[i]), e2 = B64C.indexOf(s[i + 1]);
    const e3 = B64C.indexOf(s[i + 2]), e4 = B64C.indexOf(s[i + 3]);
    bytes.push((e1 << 2) | (e2 >> 4));
    if (s[i + 2] !== "=" && e3 >= 0) bytes.push(((e2 & 15) << 4) | (e3 >> 2));
    if (s[i + 3] !== "=" && e4 >= 0) bytes.push(((e3 & 3) << 6) | e4);
  }
  return bytes;
}