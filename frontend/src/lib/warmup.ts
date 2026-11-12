/* Speed helpers.
   1. wakeServer(): the free server sleeps after 15 minutes without visits and needs
      up to a minute to wake. We call it as soon as the app opens, so it is awake by
      the time the user has typed the PIN.
   2. preloadPages(): after the first screen, load the other screens in the background,
      so opening them later is instant. */
let waking: Promise<boolean> | null = null;
let awake = false;

export function wakeServer(): Promise<boolean> {
  if (awake) return Promise.resolve(true);
  waking ??= fetch("/health", { cache: "no-store" })
    .then((r) => (awake = r.ok))
    .catch(() => false)
    .finally(() => { waking = null; });
  return waking;
}

export function serverIsAwake(): boolean {
  return awake;
}

export function preloadPages(): void {
  const load = () => {
    void import("../pages/app/Send");
    void import("../pages/app/Scan");
    void import("../pages/app/Activity");
    void import("../pages/app/MyQr");
    void import("../pages/app/PayAtShop");
    void import("../pages/app/TxDetail");
    void import("../pages/app/Settings");
    void import("../pages/app/Notifications");
    void import("../pages/services/Reload");
    void import("../pages/services/Bills");
    void import("../pages/services/Requests");
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  if (idle) idle(load);
  else setTimeout(load, 1500);
}
