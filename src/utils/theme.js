// 主题配色: 6 套主题(5 套深色 + 1 套浅紫), 通过 CSS 变量注入页面根节点
// 每个主题同时改变: 页面背景渐变、Hero 底色、主/辅强调色(按钮、圆环、开关、弹窗按钮)、状态色、车图色相
// 文字/描边/玻璃底/按键圆角也走变量(--text/--line/--glass/--btn-radius 等), 深色与浅色主题共用一套样式

export const THEMES = [
  {
    id: "obsidian",
    name: "黑",
    // 主题选择器里的三色示意: 背景 / 卡片 / 强调色
    swatches: ["#0c0f14", "#1b212c", "#5b8def"],
    vars: {
      "--bg-grad": "linear-gradient(165deg, #151821 0%, #0b0e14 45%, #04050a 100%)",
      "--bg-solid": "#0c0f14",
      "--card": "#1b212c",
      "--card-line": "rgba(255, 255, 255, 0.08)",
      "--hero-grad": "linear-gradient(160deg, rgba(91, 141, 239, 0.1) 0%, rgba(139, 110, 247, 0.05) 100%)",
      "--accent": "#5b8def",
      "--accent-rgb": "91, 141, 239",
      "--accent2": "#8b6ef7",
      "--accent2-rgb": "139, 110, 247",
      "--ok": "#34d399",
      "--ok-rgb": "52, 211, 153",
      "--warn": "#f87171",
      "--warn-rgb": "248, 113, 113",
      "--amber": "#fbbf24"
    }
  },
  {
    id: "graphite",
    name: "灰",
    swatches: ["#1a1f26", "#2b313b", "#94a3b8"],
    vars: {
      "--bg-grad": "linear-gradient(165deg, #2b313b 0%, #1b2028 45%, #0d1014 100%)",
      "--bg-solid": "#1a1f26",
      "--card": "#2a303a",
      "--card-line": "rgba(255, 255, 255, 0.08)",
      "--hero-grad": "linear-gradient(160deg, rgba(148, 163, 184, 0.16) 0%, rgba(100, 116, 139, 0.06) 100%)",
      "--accent": "#94a3b8",
      "--accent-rgb": "148, 163, 184",
      "--accent2": "#64748b",
      "--accent2-rgb": "100, 116, 139",
      "--ok": "#4ade80",
      "--ok-rgb": "74, 222, 128",
      "--warn": "#f87171",
      "--warn-rgb": "248, 113, 113",
      "--amber": "#fbbf24"
    }
  },
  {
    id: "ember",
    name: "橙",
    swatches: ["#140c06", "#2a160a", "#e79a5c"],
    vars: {
      "--bg-grad": "linear-gradient(165deg, #2a160a 0%, #170d06 45%, #070403 100%)",
      "--bg-solid": "#140c06",
      "--card": "#2a170c",
      "--card-line": "rgba(231, 154, 92, 0.12)",
      "--hero-grad": "linear-gradient(160deg, rgba(231, 154, 92, 0.12) 0%, rgba(224, 132, 63, 0.05) 100%)",
      "--accent": "#e79a5c",
      "--accent-rgb": "231, 154, 92",
      "--accent2": "#d9823f",
      "--accent2-rgb": "217, 130, 63",
      "--ok": "#34d399",
      "--ok-rgb": "52, 211, 153",
      "--warn": "#f87171",
      "--warn-rgb": "248, 113, 113",
      "--amber": "#fbbf24"
    }
  },
  {
    id: "aurora",
    name: "青",
    swatches: ["#041311", "#062a26", "#45c3b3"],
    vars: {
      "--bg-grad": "linear-gradient(165deg, #062a26 0%, #041815 45%, #020807 100%)",
      "--bg-solid": "#041311",
      "--card": "#072723",
      "--card-line": "rgba(69, 195, 179, 0.12)",
      "--hero-grad": "linear-gradient(160deg, rgba(69, 195, 179, 0.12) 0%, rgba(75, 184, 148, 0.05) 100%)",
      "--accent": "#45c3b3",
      "--accent-rgb": "69, 195, 179",
      "--accent2": "#4bb894",
      "--accent2-rgb": "75, 184, 148",
      "--ok": "#34d399",
      "--ok-rgb": "52, 211, 153",
      "--warn": "#fb7185",
      "--warn-rgb": "251, 113, 133",
      "--amber": "#fbbf24"
    }
  },
  {
    id: "snow",
    name: "白",
    swatches: ["#12151a", "#242830", "#d5dbe5"],
    vars: {
      "--bg-grad": "linear-gradient(165deg, #2b2f37 0%, #1a1d23 45%, #0a0c0f 100%)",
      "--bg-solid": "#12151a",
      "--card": "#242830",
      "--card-line": "rgba(255, 255, 255, 0.10)",
      "--hero-grad": "linear-gradient(160deg, rgba(213, 219, 229, 0.10) 0%, rgba(152, 163, 179, 0.05) 100%)",
      "--accent": "#d5dbe5",
      "--accent-rgb": "213, 219, 229",
      "--accent2": "#98a3b3",
      "--accent2-rgb": "152, 163, 179",
      "--ok": "#34d399",
      "--ok-rgb": "52, 211, 153",
      "--warn": "#f87171",
      "--warn-rgb": "248, 113, 113",
      "--amber": "#fbbf24",
      // 白色强调底上的文字需深色, 否则看不清
      "--on-accent": "#14171c"
    }
  },
  {
    id: "violet",
    name: "紫",
    // 浅色主题: 导航栏需要深色字
    light: true,
    swatches: ["#d5b2fb", "#f3ecfd", "#7c3aed"],
    vars: {
      "--bg-grad": "linear-gradient(165deg, #f3ecfd 0%, #e6d8fb 45%, #d5b2fb 100%)",
      "--bg-solid": "#efe6fc",
      "--card": "#fbf7ff",
      "--card-line": "rgba(91, 60, 120, 0.16)",
      "--hero-grad": "linear-gradient(160deg, #f1e6fe 0%, #ddc4fb 100%)",
      "--accent": "#7c3aed",
      "--accent-rgb": "124, 58, 237",
      "--accent2": "#c084fc",
      "--accent2-rgb": "192, 132, 252",
      "--ok": "#16a34a",
      "--ok-rgb": "22, 163, 74",
      "--warn": "#dc2626",
      "--warn-rgb": "220, 38, 38",
      "--amber": "#f59e0b",
      "--amber-rgb": "245, 158, 11",
      "--on-accent": "#ffffff",
      // 浅底深字
      "--text": "#2a1a44",
      "--text-soft": "rgba(42, 26, 68, 0.82)",
      "--text-muted": "rgba(42, 26, 68, 0.58)",
      "--text-dim": "rgba(42, 26, 68, 0.42)",
      // 贴纸风格: 白色描边 + 白色玻璃卡片 + 紫色柔和投影
      "--line": "rgba(255, 255, 255, 0.92)",
      "--line-weak": "rgba(255, 255, 255, 0.7)",
      "--line-strong": "rgba(124, 58, 237, 0.35)",
      "--glass-grad": "linear-gradient(160deg, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0.66) 100%)",
      "--glass": "rgba(255, 255, 255, 0.7)",
      "--glass-weak": "rgba(255, 255, 255, 0.62)",
      "--glass-strong": "rgba(124, 58, 237, 0.12)",
      "--glass-hi": "rgba(124, 58, 237, 0.14)",
      "--chip-bg": "rgba(255, 255, 255, 0.78)",
      "--mask": "rgba(58, 36, 88, 0.42)",
      "--knob": "#ffffff",
      "--pill-off": "#b9a6d8",
      "--ring-line": "rgba(124, 58, 237, 0.22)",
      "--ring-inner": "radial-gradient(circle at 50% 40%, #ffffff, #e6d8fb)",
      "--icon-filter": "brightness(0)",
      "--icon-glow": "rgba(124, 58, 237, 0.45)",
      // 大圆角按键(贴纸感)
      "--btn-radius": "36rpx",
      "--btn-radius-sm": "26rpx",
      "--card-shadow": "0 10rpx 28rpx rgba(91, 60, 120, 0.16)",
      "--car-shadow": "drop-shadow(0 26rpx 50rpx rgba(91, 60, 120, 0.26))",
      // 卡通贴纸风: 粗白描边 + 实心描边投影 + 圆体字 + 文字白描边
      "--font-family": "\"MiSans Rounded\", \"HarmonyOS Sans Rounded\", \"OPPO Sans\", \"PingFang SC\", \"Helvetica Neue\", sans-serif",
      "--btn-line": "4rpx solid #ffffff",
      "--sticker-line": "4rpx solid #ffffff",
      "--card-radius": "28rpx",
      "--btn-shadow": "0 8rpx 0 rgba(91, 60, 120, 0.28), 0 16rpx 28rpx rgba(91, 60, 120, 0.16)",
      "--sticker-text": "0 1rpx 0 #ffffff, 1rpx 0 0 #ffffff, -1rpx 0 0 #ffffff, 0 -1rpx 0 #ffffff"
    }
  },
  {
    id: "cyber",
    name: "赛",
    swatches: ["#05060a", "#0d1220", "#3ecfb2"],
    vars: {
      "--bg-grad": "linear-gradient(165deg, #0b1020 0%, #05070d 50%, #010204 100%)",
      "--bg-solid": "#05060a",
      "--card": "#0d1220",
      "--card-line": "rgba(62, 207, 178, 0.10)",
      "--hero-grad": "linear-gradient(160deg, rgba(62, 207, 178, 0.10) 0%, rgba(201, 100, 163, 0.06) 100%)",
      "--accent": "#3ecfb2",
      "--accent-rgb": "62, 207, 178",
      "--accent2": "#c964a3",
      "--accent2-rgb": "201, 100, 163",
      "--ok": "#3ecfb2",
      "--ok-rgb": "62, 207, 178",
      "--warn": "#e8697d",
      "--warn-rgb": "232, 105, 125",
      "--amber": "#e3b95f",
      "--amber-rgb": "227, 185, 95",
      "--on-accent": "#03110f"
    }
  }
];

// 车图着色: 新插图车身为白色+紫调, 纯白无法用 hue-rotate 直接改色,
// 先用 sepia 压成暖灰底再 hue-rotate 到主题色相, 最后 saturate 提彩度
const CAR_FILTERS = {
  obsidian: "sepia(1) hue-rotate(172deg) saturate(3.2) brightness(0.9)",
  graphite: "sepia(0.6) hue-rotate(190deg) saturate(0.3) brightness(1.02)",
  ember: "sepia(0.95) hue-rotate(-40deg) saturate(2.6) brightness(0.8)",
  aurora: "sepia(1) hue-rotate(135deg) saturate(2.6) brightness(0.95)",
  snow: "sepia(0.15) saturate(0.2) brightness(1.06)",
  violet: "saturate(1.06) brightness(1.02)",
  cyber: "sepia(1) hue-rotate(120deg) saturate(2.1) brightness(0.9)"
};

// 深色主题的公共默认值(浅色主题在自身 vars 里覆盖)
const DARK_TOKENS = {
  "--text": "#ffffff",
  "--text-soft": "rgba(233, 237, 243, 0.9)",
  "--text-muted": "rgba(233, 237, 243, 0.6)",
  "--text-dim": "rgba(233, 237, 243, 0.4)",
  "--line": "rgba(255, 255, 255, 0.08)",
  "--line-weak": "rgba(255, 255, 255, 0.06)",
  "--line-strong": "rgba(255, 255, 255, 0.18)",
  "--glass-grad": "linear-gradient(160deg, rgba(255, 255, 255, 0.07) 0%, rgba(255, 255, 255, 0.02) 100%)",
  "--glass": "rgba(255, 255, 255, 0.06)",
  "--glass-weak": "rgba(255, 255, 255, 0.05)",
  "--glass-strong": "rgba(255, 255, 255, 0.12)",
  "--glass-hi": "rgba(255, 255, 255, 0.08)",
  "--chip-bg": "rgba(0, 0, 0, 0.36)",
  "--mask": "rgba(4, 7, 18, 0.68)",
  "--knob": "#e9edf3",
  "--pill-off": "#3d4655",
  "--ring-line": "rgba(255, 255, 255, 0.12)",
  "--ring-inner": "radial-gradient(circle at 50% 40%, rgba(255, 255, 255, 0.06), rgba(0, 0, 0, 0.4))",
  "--icon-filter": "brightness(0) invert(1)",
  "--icon-glow": "rgba(255, 255, 255, 0.6)",
  "--btn-radius": "22rpx",
  "--btn-radius-sm": "14rpx",
  "--card-shadow": "none",
  "--car-shadow": "drop-shadow(0 30rpx 60rpx rgba(0, 0, 0, 0.5))",
  "--font-family": "-apple-system, BlinkMacSystemFont, \"PingFang SC\", \"Helvetica Neue\", sans-serif",
  "--btn-line": "1rpx solid rgba(255, 255, 255, 0.08)",
  "--card-radius": "16rpx",
  "--btn-shadow": "none",
  "--sticker-text": "none"
};

// 主题的形状与质感(不只换色): 卡片/按钮圆角、按钮描边、投影、强调渐变
// 圆角为 0 时整套 UI 变直角; pill-radius 控制胶囊控件是圆头还是方角
const SHAPE_TOKENS = {
  obsidian: {
    "--card-radius": "26rpx",
    "--btn-radius": "22rpx",
    "--btn-radius-sm": "14rpx",
    "--pill-radius": "999rpx",
    "--accent-grad": "linear-gradient(135deg, var(--accent), var(--accent2))"
  },
  graphite: {
    "--card-radius": "12rpx",
    "--btn-radius": "10rpx",
    "--btn-radius-sm": "8rpx",
    "--pill-radius": "12rpx",
    "--btn-line": "1rpx solid rgba(255, 255, 255, 0.12)",
    "--btn-shadow": "inset 0 1rpx 0 rgba(255, 255, 255, 0.08)",
    "--accent-grad": "linear-gradient(135deg, #aab6c6, #5c6b7e)",
    "--on-accent": "#0f141a"
  },
  ember: {
    "--card-radius": "20rpx",
    "--btn-radius": "14rpx",
    "--btn-radius-sm": "10rpx",
    "--pill-radius": "14rpx",
    "--btn-line": "2rpx solid rgba(240, 138, 69, 0.22)",
    "--btn-shadow": "0 6rpx 0 rgba(120, 45, 0, 0.18)",
    "--accent-grad": "linear-gradient(135deg, #f0a05e, #e0843f)",
    "--on-accent": "#1a0d03"
  },
  aurora: {
    "--card-radius": "40rpx",
    "--btn-radius": "26rpx",
    "--btn-radius-sm": "20rpx",
    "--pill-radius": "999rpx",
    "--btn-line": "1rpx solid rgba(53, 184, 168, 0.14)",
    "--btn-shadow": "0 0 18rpx rgba(53, 184, 168, 0.08)",
    "--accent-grad": "linear-gradient(135deg, #4cc4b4, #4bb894)",
    "--on-accent": "#03201c"
  },
  snow: {
    "--card-radius": "22rpx",
    "--btn-radius": "16rpx",
    "--btn-radius-sm": "12rpx",
    "--pill-radius": "16rpx",
    "--btn-line": "1rpx solid rgba(255, 255, 255, 0.14)",
    "--accent-grad": "linear-gradient(135deg, #dbe1ea, #9aa5b4)",
    "--on-accent": "#11151a"
  },
  violet: {
    "--pill-radius": "999rpx",
    "--accent-grad": "linear-gradient(135deg, #7c3aed, #b07ce8)"
  },
  cyber: {
    "--card-radius": "0rpx",
    "--btn-radius": "0rpx",
    "--btn-radius-sm": "0rpx",
    "--pill-radius": "0rpx",
    "--btn-line": "1rpx solid rgba(62, 207, 178, 0.26)",
    "--btn-shadow": "0 0 12rpx rgba(62, 207, 178, 0.10)",
    "--accent-grad": "linear-gradient(135deg, #3ecfb2, #b2649a)",
    "--font-family": "\"Bahnschrift\", \"DIN Alternate\", \"PingFang SC\", sans-serif"
  }
};

// 批量补齐公共变量(amber 的 rgb 用于半透明强调; 强调底文字默认白色; 车图 filter)
THEMES.forEach((t) => {
  Object.keys(DARK_TOKENS).forEach((k) => {
    if (!t.vars[k]) t.vars[k] = DARK_TOKENS[k];
  });
  const shape = SHAPE_TOKENS[t.id];
  if (shape) Object.keys(shape).forEach((k) => { t.vars[k] = shape[k]; });
  if (!t.vars["--amber-rgb"]) t.vars["--amber-rgb"] = "251, 191, 36";
  if (!t.vars["--on-accent"]) t.vars["--on-accent"] = "#ffffff";
  t.vars["--car-filter"] = CAR_FILTERS[t.id] || "none";
});

export function getTheme(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

// 生成可直接绑定到 :style 的 CSS 变量字符串
export function themeStyle(id) {
  const t = getTheme(id);
  return Object.keys(t.vars)
    .map((k) => k + ":" + t.vars[k] + ";")
    .join("");
}

// 当前主题的主强调色(供 switch 等原生组件 color 属性使用)
export function themeAccent(id) {
  return getTheme(id).vars["--accent"];
}

// 原生导航栏底色(与页面底色一致)
export function themeNavColor(id) {
  return getTheme(id).vars["--bg-solid"];
}

// 应用主题到原生导航栏(浅色主题黑字, 深色主题白字)
export function applyNavTheme(id) {
  if (uni.setNavigationBarColor) {
    const t = getTheme(id);
    uni.setNavigationBarColor({
      frontColor: t.light ? "#000000" : "#ffffff",
      backgroundColor: themeNavColor(id)
    });
  }
}
