/* Bottom navigation: Home, Transfer, Scan (big button), Activity, My QR */
import { NavLink } from "react-router";

import { useI18n } from "../i18n/I18nProvider";
import { Icon } from "./Icon";

export function BottomNav() {
  const { t } = useI18n();
  return (
    <nav className="bnav" aria-label="Main">
      <NavLink to="/home"><Icon name="home" /><span>{t("nav.home")}</span></NavLink>
      <NavLink to="/send"><Icon name="transfer" /><span>{t("nav.transfer")}</span></NavLink>
      <NavLink to="/scan" aria-label={t("nav.scan")}>
        <span className="scanfab"><Icon name="scan" /></span>
      </NavLink>
      <NavLink to="/activity"><Icon name="activity" /><span>{t("nav.activity")}</span></NavLink>
      <NavLink to="/receive"><Icon name="qr" /><span>{t("nav.myqr")}</span></NavLink>
    </nav>
  );
}
