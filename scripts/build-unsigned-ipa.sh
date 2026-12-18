#!/bin/bash
# DCloud iOS 离线打包（5.39 / CocoaPods 工程）→ 未签名 IPA
set -euo pipefail

APPID="${APPID:-__UNI__571A37D}"
BUNDLE_ID="${BUNDLE_ID:-com.p408.remote}"
APP_NAME="${APP_NAME:-Zzz}"
APP_VER="${APP_VER:-1.0.2}"
APP_KEY="${APP_KEY:-}"
SDK_DIR="${SDK_DIR:-sdk/ios-offline-sdk}"
WWW_DIR="${WWW_DIR:-www}"
OUT_DIR="${OUT_DIR:-out}"
ICON_PNG="${ICON_PNG:-assets/AppIcon.png}"
ICON_JSON="${ICON_JSON:-assets/AppIcon-Contents.json}"

log() { printf '\n=== %s ===\n' "$1"; }

log "1/9 定位工程"
[ -d "$SDK_DIR" ] || { echo "找不到 SDK 目录: $SDK_DIR"; exit 1; }
XCODEPROJ="$(find "$SDK_DIR" -maxdepth 3 -name 'HBuilder-Hello.xcodeproj' -print -quit || true)"
[ -n "$XCODEPROJ" ] || { echo "SDK 里没有 HBuilder-Hello.xcodeproj"; exit 1; }
PROJ="$(dirname "$XCODEPROJ")"
echo "工程根: $PROJ"

log "2/9 同步 App 资源"
APPS_DIR="$PROJ/HBuilder-Hello/Pandora/apps"
rm -rf "$APPS_DIR"
mkdir -p "$APPS_DIR/$APPID/www"
cp -R "$WWW_DIR"/. "$APPS_DIR/$APPID/www/"
echo "已写入 $APPS_DIR/$APPID/www（$(find "$APPS_DIR/$APPID/www" -type f | wc -l | tr -d ' ') 个文件）"

log "3/9 写入 App 图标"
ICON_DIR="$PROJ/HBuilder/Images.xcassets/AppIcon.appiconset"
if [ -f "$ICON_PNG" ] && [ -f "$ICON_JSON" ]; then
  mkdir -p "$ICON_DIR"
  cp "$ICON_PNG" "$ICON_DIR/AppIcon.png"
  cp "$ICON_JSON" "$ICON_DIR/Contents.json"
  echo "已写入图标: $ICON_DIR/AppIcon.png"
else
  echo "未找到图标素材，跳过"
fi

log "4/9 写 control.xml"
cat > "$PROJ/HBuilder-Hello/control.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<HBuilder debug="false" version="1.9.9.81747">
	<apps>
		<app appid="$APPID" appver="$APP_VER"/>
	</apps>
</HBuilder>
XML

log "5/9 配置 Info.plist"
PLIST="$PROJ/HBuilder-Hello/HBuilder-Hello-Info.plist"
[ -f "$PLIST" ] || { echo "没找到 $PLIST"; exit 1; }
PB=/usr/libexec/PlistBuddy
set_key() {
  $PB -c "Delete :$1" "$PLIST" >/dev/null 2>&1 || true
  $PB -c "Add :$1 $2 $3" "$PLIST"
}
set_key "CFBundleDisplayName" string "$APP_NAME"
set_key "NSBluetoothAlwaysUsageDescription" string "用于连接车辆蓝牙模块，在无网络时控车"
set_key "NSBluetoothPeripheralUsageDescription" string "用于连接车辆蓝牙模块，在无网络时控车"
set_key "NSCameraUsageDescription" string "用于扫描车辆绑定二维码"
set_key "NSPhotoLibraryUsageDescription" string "用于从相册选择图片"
set_key "NSLocalNetworkUsageDescription" string "用于连接车辆设备"
if [ -n "$APP_KEY" ]; then
  set_key "dcloud_appkey" string "$APP_KEY"
  echo "已写入 dcloud_appkey"
fi

log "6/9 调整 Podfile（蓝牙 / 扫码子模块，去掉不需要的定位）"
PODFILE="$PROJ/Podfile"
[ -f "$PODFILE" ] || { echo "没找到 Podfile"; exit 1; }
perl -pi -e "s{^source 'https://github.com/CocoaPods/Specs.git'}{source 'https://cdn.cocoapods.org/'}" "$PODFILE"
perl -pi -e "s{^source 'https://github.com/volcengine/volcengine-specs.git'}{}" "$PODFILE"
perl -pi -e "s{^#   'Barcode'}{  'Barcode'}" "$PODFILE"
perl -pi -e "s{^#   'BlueTooth'}{  'BlueTooth'}" "$PODFILE"
perl -pi -e "s{^\s*'Geolocation-Tencent',}{#   'Geolocation-Tencent',}" "$PODFILE"
grep -nE "'Barcode'|'BlueTooth'|'Geolocation-Tencent'|^source" "$PODFILE" || true

log "7/9 pod install"
( cd "$PROJ" && pod install --repo-update 2>&1 | tail -n 30 )

log "8/9 生成 scheme 并编译"
TARGET_ID="$(cd "$PROJ" && python3 - <<'PY'
import re
src = open('HBuilder-Hello.xcodeproj/project.pbxproj', encoding='utf-8').read()
for m in re.finditer(r'([0-9A-Fa-f]{24}) /\* HBuilder \*/ = \{([\s\S]{0,1200}?)\};', src):
    if 'PBXNativeTarget' in m.group(2):
        print(m.group(1)); break
PY
)"
[ -n "$TARGET_ID" ] || { echo "找不到 HBuilder target"; exit 1; }
echo "target = $TARGET_ID"

mkdir -p "$PROJ/HBuilder-Hello.xcodeproj/xcshareddata/xcschemes"
cat > "$PROJ/HBuilder-Hello.xcodeproj/xcshareddata/xcschemes/HBuilder.xcscheme" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion="1500" version="1.7">
   <BuildAction parallelizeBuildables="YES" buildImplicitDependencies="YES">
      <BuildActionEntries>
         <BuildActionEntry buildForTesting="YES" buildForRunning="YES" buildForProfiling="YES" buildForArchiving="YES" buildForAnalyzing="YES">
            <BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="$TARGET_ID" BuildableName="HBuilder.app" BlueprintName="HBuilder" ReferencedContainer="container:HBuilder-Hello.xcodeproj"/>
         </BuildActionEntry>
      </BuildActionEntries>
   </BuildAction>
   <LaunchAction buildConfiguration="Release" selectedDebuggerIdentifier="Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier="Xcode.DebuggerFoundation.Launcher.LLDB" launchStyle="0" useCustomWorkingDirectory="NO" ignoresPersistentStateOnLaunch="NO" debugDocumentVersioning="YES" debugServiceExtension="internal" allowLocationSimulation="YES">
      <BuildableProductRunnable runnableDebuggingMode="0">
         <BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="$TARGET_ID" BuildableName="HBuilder.app" BlueprintName="HBuilder" ReferencedContainer="container:HBuilder-Hello.xcodeproj"/>
      </BuildableProductRunnable>
   </LaunchAction>
   <ArchiveAction buildConfiguration="Release" revealArchiveInOrganizer="YES"/>
</Scheme>
XML

( cd "$PROJ" && xcodebuild \
    -workspace HBuilder-Hello.xcworkspace \
    -scheme HBuilder \
    -configuration Release \
    -sdk iphoneos \
    -destination 'generic/platform=iOS' \
    -derivedDataPath build \
    PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID" \
    CODE_SIGNING_ALLOWED=NO \
    CODE_SIGNING_REQUIRED=NO \
    CODE_SIGN_IDENTITY="" \
    CODE_SIGN_ENTITLEMENTS="" \
    EXPANDED_CODE_SIGN_IDENTITY="" \
    DEVELOPMENT_TEAM="" \
    ENABLE_BITCODE=NO \
    SWIFT_VERSION=5.0 \
    MARKETING_VERSION="$APP_VER" \
    CURRENT_PROJECT_VERSION=1 \
    ALWAYS_EMBED_SWIFT_STANDARD_LIBRARIES=YES \
    LIBRARY_SEARCH_PATHS='$(inherited) $(TOOLCHAIN_DIR)/usr/lib/swift/$(PLATFORM_NAME) $(SDKROOT)/usr/lib/swift' \
    build 2>&1 | tail -n 80 )

APP_PATH="$(find "$PROJ/build/Build/Products/Release-iphoneos" -maxdepth 1 -name 'HBuilder.app' -print -quit || true)"
[ -n "$APP_PATH" ] || APP_PATH="$(find "$PROJ/build/Build/Products/Release-iphoneos" -maxdepth 1 -name '*.app' -print -quit || true)"
[ -n "$APP_PATH" ] || { echo "编译产物里没有 .app"; exit 1; }
echo "产物: $APP_PATH"

log "9/9 打包未签名 IPA"
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR/Payload"
cp -R "$APP_PATH" "$OUT_DIR/Payload/"
/usr/bin/plutil -replace CFBundleIdentifier -string "$BUNDLE_ID" "$OUT_DIR/Payload/$(basename "$APP_PATH")/Info.plist" || true
( cd "$OUT_DIR" && /usr/bin/zip -qry "$APP_NAME-unsigned.ipa" Payload )
ls -lh "$OUT_DIR/$APP_NAME-unsigned.ipa"
echo "DONE"