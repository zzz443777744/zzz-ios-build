# Zzz · iOS 未签名 IPA（GitHub Actions 云构建）

用 GitHub Actions 的免费 macOS 机器，把 DCloud iOS 离线打包工程（5.39，CocoaPods 工程）编译成**未签名 `.ipa`**；
再用 Sideloadly / AltStore 以免费 Apple ID 签名装到 iPhone。签名 7 天有效，到期重签。

---

## 目录说明

| 路径 | 作用 |
| --- | --- |
| `www/` | uni-app 编译出的 App 资源（v1.0.2），构建时整个拷进 `Pandora/apps/<appid>/www` |
| `src/` | uni-app 源码，改功能改这里，改完重新生成 `www/` |
| `sdk/ios-offline-sdk/` | DCloud iOS 离线 SDK 5.39（已在本机就位，**不进 git**） |
| `scripts/build-unsigned-ipa.sh` | 套资源 → 改 control.xml / Info.plist / Podfile → `pod install` → `xcodebuild` 关签名 → 打 `Payload` 成 ipa |
| `.github/workflows/ios-unsigned.yml` | CI 流程，手动触发或 push 到 main |

---

## 已配置好的参数

| 项 | 值 |
| --- | --- |
| AppID | `__UNI__571A37D` |
| iOS Bundle ID | `com.p408.remote`（正式版记录已建） |
| Android 包名 | `com.p408.remote`（测试版记录已建，与 iOS 并存，互不影响） |
| iOS 离线打包 AppKey | `f1689eaac39914e9b5d4cd5b2d69d97c` |
| 版本 | versionName `1.0.2` |
| SDK / HBuilderX | 都是 `5.39`（HBuilderX `5.39.2026120809`） |

---

## SDK 的实际结构（脚本按这个写）

```
sdk/ios-offline-sdk/
├── uniapp.podspec              ← pod 'uniapp', :path => '..'
├── SDK/                        ← Bundles / inc / Libs / UTS，1.7 GB
└── HBuilder-Hello/
    ├── HBuilder-Hello.xcodeproj
    ├── Podfile                 ← 蓝牙/扫码子模块默认被注释，脚本会打开
    ├── uniapp_config.rb
    └── HBuilder-Hello/
        ├── control.xml         ← 脚本改写 appid / appver
        ├── HBuilder-Hello-Info.plist  ← 写 dcloud_appkey、显示名、权限文案
        └── Pandora/apps/<appid>/www   ← 脚本放 App 资源
```

两点关键：这个版本**没有 dcloud_control.xml，只有 `control.xml`**；工程用 **CocoaPods** 管理依赖，
所以必须先 `pod install` 出 `HBuilder-Hello.xcworkspace`，再按 scheme `HBuilder` 编译。

---

## 一次性准备

1. **DCloud 账号**：手机号已绑定（180\*\*\*\*2057）。实名认证还没做
   （`https://dev.dcloud.net.cn/pages/user/info`），SDK 走网盘下载不受影响，但建议补上。

2. **SDK 已有**，在本机 `sdk/ios-offline-sdk/`。要重新下就去网盘：
   - 和彩云 `https://yun.139.com/shareweb/#/w/i/2zwSfv55Aqx6j`（目录 `5.39`）
   - 百度网盘 `https://pan.baidu.com/s/1B5bLwMcEQ3P6LRSgl4tQ3g?pwd=a6sb` 提取码 `a6sb`

3. **建 GitHub public 仓库**，把本目录除 `sdk/` 外的内容推上去。
   SDK 压缩包 600 MB 左右，超过仓库单文件 100 MB 限制，所以：
   把它传到该仓库的 **Release**，直链填进 Secret `IOS_SDK_URL`（`Settings → Secrets and variables → Actions`）。

4. **AppKey** 已生成。触发流水线时填 `app_key` 输入框，或在 `Settings → Variables` 存 `APP_KEY` 让流程默认带上。

---

## 出包

`Actions → iOS 未签名 IPA → Run workflow` → 跑完在 **Artifacts** 下 `Zzz-unsigned-ipa`，内含 `Zzz-unsigned.ipa`。

改了 App 功能要重出包：先用 HBuilderX 重新生成 `unpackage/dist/build/app-plus`，整个覆盖到 `www/`，再 push。

---

## 装到 iPhone（免费 Apple ID）

1. 装 **Sideloadly**（sideloadly.io）和 **iTunes**（微软商店版，装驱动用）。
2. iPhone 数据线连电脑，解锁、点“信任此电脑”。
3. Sideloadly 选 `Zzz-unsigned.ipa`，Apple 账号填免费 Apple ID，Start。
4. 手机上 `设置 → 通用 → VPN与设备管理` 信任证书；iOS 16+ 还要在
   `设置 → 隐私与安全性 → 开发者模式` 打开并重启。
5. **7 天到期**重做第 3 步；或用 AltStore + AltServer，同一 WiFi 下自动续签（电脑要开机）。

免费 Apple ID 限制：同时最多 3 个自签 App、单个 7 天、不能用推送。

---

## 目前状态

- `www/` 是最新 v1.0.2（含蓝牙、扫码模块）。
- CI 还没真跑过：SDK 刚到位，脚本已按 5.39 的真实结构重写，第一次跑仍可能因
  CocoaPods 拉取或 Xcode 版本报错，把日志贴出来我按报错改。
- 蓝牙/扫码依赖 Podfile 里的 `BlueTooth`、`Barcode` 两个子模块，脚本会自动把注释打开；
  如果装好后点“蓝牙控车”闪退，先回看 `pod install` 日志里这两个 subspec 是否真的装上了。
- 图标已放到 `HBuilder/Images.xcassets/AppIcon.appiconset/AppIcon.png`（1024，白底黑字 Zzz）。