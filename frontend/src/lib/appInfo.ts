/* Server settings the app needs (maintenance, support email, ALLOW_KYC_SKIP).
   Asked once and shared by every screen that needs it. */
import { useEffect, useState } from "react";

import { authApi } from "../api/endpoints";

export type AppInfo = Awaited<ReturnType<typeof authApi.appInfo>>;

let cached: Promise<AppInfo> | null = null;

export function getAppInfo(): Promise<AppInfo> {
  if (!cached) {
    cached = authApi.appInfo();
    cached.catch(() => { cached = null; }); // ask again next time
  }
  return cached;
}

export function useAppInfo(): AppInfo | null {
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => {
    let live = true;
    getAppInfo().then((i) => live && setInfo(i)).catch(() => {});
    return () => { live = false; };
  }, []);
  return info;
}
