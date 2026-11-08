import { useNavigate } from "react-router";

import { Button } from "../../components/Button";
import { Notice } from "../../components/Feedback";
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
      <Notice>
        <b>{t("common.simulation")}: </b>{t("privacy.sim")}
      </Notice>
      <div className="bottom-actions">
        <Button onClick={() => navigate("/register/phone")}>{t("privacy.agree")}</Button>
      </div>
    </Screen>
  );
}
