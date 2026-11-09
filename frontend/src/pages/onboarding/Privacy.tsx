import { Link, useNavigate } from "react-router";

import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { BackButton, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";

export default function Privacy() {
  const navigate = useNavigate();
  const { t } = useI18n();
  return (
    <Screen className="pad-x">
      <BackButton dark to="/language" />
      <span className="badge" style={{ alignSelf: "flex-start", marginTop: 6 }}>
        <Icon name="lock" /> {t("privacy.badge")}
      </span>
      <h1 className="h-acc">{t("privacy.title")}</h1>
      <div className="card policy">
        <p>{t("privacy.p1")}</p>
        <p>{t("privacy.p2")}</p>
        <p>{t("privacy.p3")}</p>
        <p>{t("privacy.p4")}</p>
      </div>
      <p className="small muted" style={{ textAlign: "center", marginTop: 14, lineHeight: 1.8 }}>
        {t("privacy.agreeLinks")} <Link to="/privacy-policy" style={{ color: "var(--red)", fontWeight: 700 }}>{t("legal.privacy")}</Link>
        {" · "}<Link to="/terms" style={{ color: "var(--red)", fontWeight: 700 }}>{t("legal.terms")}</Link>
      </p>
      <div className="bottom-actions">
        <Button onClick={() => navigate("/register/phone")}>{t("privacy.agree")}</Button>
      </div>
    </Screen>
  );
}
