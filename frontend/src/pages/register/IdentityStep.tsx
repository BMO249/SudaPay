import { useState } from "react";
import { useNavigate } from "react-router";

import { Button } from "../../components/Button";
import { Field, FieldError } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { Hero, Screen, Steps } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useReg } from "./RegisterFlow";

export default function IdentityStep() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { data, update } = useReg();
  // common choices are one tap; any other nationality can be typed
  const QUICK = ["Sudanese", "Malaysian"];
  const [choice, setChoice] = useState(QUICK.includes(data.nationality) ? data.nationality : "other");
  const [other, setOther] = useState(QUICK.includes(data.nationality) ? "" : data.nationality);
  const [idType, setIdType] = useState(data.idType);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const nationality = choice === "other" ? other.trim() : choice;
    if (nationality.length < 2 || !idType) {
      setError(t("val.required"));
      return;
    }
    // a new ID type needs new photos
    update({ nationality, idType, photosDone: data.idType === idType ? data.photosDone : false });
    navigate("/register/id-photo");
  };

  return (
    <Screen>
      <Hero back="/register/personal" title={t("reg.identity.title")}>
        <Steps step={4} />
      </Hero>
      <div className="pad-x grow">
        <div className="field">
          <span className="label">{t("reg.identity.nationality")}</span>
          <div className="seg" style={{ marginTop: 0 }}>
            <button type="button" className={choice === "Sudanese" ? "on" : ""} onClick={() => setChoice("Sudanese")}>{t("reg.identity.sudanese")}</button>
            <button type="button" className={choice === "Malaysian" ? "on" : ""} onClick={() => setChoice("Malaysian")}>{t("reg.identity.malaysian")}</button>
            <button type="button" className={choice === "other" ? "on" : ""} onClick={() => setChoice("other")}>{t("reg.identity.other")}</button>
          </div>
        </div>
        {choice === "other" && (
          <Field label={t("reg.identity.otherName")} value={other} onChange={(e) => setOther(e.target.value)} maxLength={60} />
        )}

        <div className="field" style={{ marginBottom: 0 }}>
          <span className="label">{t("reg.identity.idType")}</span>
        </div>
        <div className="choice" style={{ marginTop: 4 }} role="radiogroup">
          <button type="button" role="radio" aria-checked={idType === "national_id"}
                  className={idType === "national_id" ? "sel" : ""} onClick={() => setIdType("national_id")}>
            <Icon name="idcard" />
            <span>{t("reg.identity.nationalId")}<small>{t("reg.identity.nationalIdHint")}</small></span>
            <span className="end">{idType === "national_id" && <Icon name="check" />}</span>
          </button>
          <button type="button" role="radio" aria-checked={idType === "passport"}
                  className={idType === "passport" ? "sel" : ""} onClick={() => setIdType("passport")}>
            <Icon name="passport" />
            <span>{t("reg.identity.passport")}<small>{t("reg.identity.passportHint")}</small></span>
            <span className="end">{idType === "passport" && <Icon name="check" />}</span>
          </button>
        </div>
        <FieldError error={error} />
        <div className="bottom-actions">
          <Button onClick={submit}>{t("common.continue")}</Button>
        </div>
      </div>
    </Screen>
  );
}
