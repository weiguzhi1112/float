import { useEffect } from "react";

/** 通话界面打开期间保持屏幕常亮；切回前台时重新申请。不支持的浏览器直接忽略 */
export function useCallWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let closed = false;
    const acquire = async () => {
      if (closed || document.hidden || !("wakeLock" in navigator) || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (closed) void next.release(); else lock = next;
      } catch { /* 省电模式等情况下会被拒绝 */ }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release().catch(() => {});
    };
  }, []);
}
