/* Small bars at the top: offline notice and "new version ready". */
import { useI18n } from "../i18n/I18nProvider";
import { useInstall, useOnline, useUpdate } from "../lib/pwa";
import { Icon } from "./Icon";

export function AppBanners() {
  const { t } = useI18n();
  const online = useOnline();
  const { ready, update } = useUpdate();
  return (
    <>
      {!online && (
        <div className="app-banner offline" role="status"><Icon name="wifi" size={16} /> {t("pwa.offline")}</div>
      )}
      {ready && (
        <div className="app-banner" role="status">
          <Icon name="refresh" size={16} /> {t("pwa.update")}
          <button type="button" onClick={update}>{t("pwa.reload")}</button>
        </div>
      )}
    </>
  );
}

/** "Install SudaPay" card (Settings and Welcome). Hidden when not possible. */
export function InstallCard({ light = false }: { light?: boolean }) {
  const { t } = useI18n();
  const { canInstall, showIosHint, install } = useInstall();
  if (!canInstall && !showIosHint) return null;
  return (
    <div className={`install-card ${light ? "light" : ""}`}>
      <img src="/icons/icon-192.png" alt="" width={40} height={40} />
      <div style={{ flex: 1 }}>
        <b>{t("pwa.install")}</b>
        <small>{canInstall ? t("pwa.installText") : t("pwa.iosHint")}</small>
      </div>
      {canInstall && <button type="button" onClick={install}><Icon name="download" size={18} /></button>}
    </div>
  );
}
