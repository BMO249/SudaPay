/* "SudaPay is under maintenance" screen.
   Shown when the server answers MAINTENANCE (the owner set MAINTENANCE_MODE=true on the server),
   or when the app opens during maintenance. "Try again" checks the server. */
import { useEffect, useState } from "react";

import { authApi } from "../api/endpoints";
import { useI18n } from "../i18n/I18nProvider";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Screen } from "./Screen";

export function MaintenanceGate() {
  const { t } = useI18n();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const show = () => setOn(true);
    window.addEventListener("sp:maintenance", show);
    authApi.appInfo().then((i) => i.maintenance && setOn(true)).catch(() => {});
    return () => window.removeEventListener("sp:maintenance", show);
  }, []);

  const retry = async () => {
    setBusy(true);
    try {
      const info = await authApi.appInfo();
      if (!info.maintenance) window.location.reload();
    } catch { /* still down */ } finally {
      setBusy(false);
    }
  };

  if (!on) return null;
  return (
    <div className="maintenance" role="alertdialog" aria-live="assertive">
      <Screen className="center pad-x">
        <div className="icon-circle"><Icon name="settings" /></div>
        <h1>{t("maint.title")}</h1>
        <p className="sub" style={{ maxWidth: 320 }}>{t("maint.text")}</p>
        <Button loading={busy} onClick={retry} style={{ maxWidth: 320 }}>{t("maint.retry")}</Button>
      </Screen>
    </div>
  );
}
