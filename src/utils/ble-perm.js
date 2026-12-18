let granted = false;

export function ensureBlePermissions() {
  return new Promise((resolve) => {
    if (granted) {
      resolve(true);
      return;
    }
    // #ifdef APP-PLUS
    try {
      if (typeof plus !== "undefined" && plus.os && plus.os.name === "Android") {
        const ver = parseInt(String(plus.os.version || "0"), 10) || 0;
        if (ver < 6) {
          granted = true;
          resolve(true);
          return;
        }
        const perms = ver >= 12
          ? ["android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_CONNECT", "android.permission.ACCESS_FINE_LOCATION"]
          : ["android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"];
        plus.android.requestPermissions(perms, (res) => {
          const denied = ((res && res.deniedAlways && res.deniedAlways.length) || (res && res.deniedPresent && res.deniedPresent.length)) ? true : false;
          if (!denied) granted = true;
          resolve(!denied);
        }, () => {
          resolve(false);
        });
        return;
      }
    } catch (e) {}
    // #endif
    granted = true;
    resolve(true);
  });
}