import { useState } from "react";
import { useNavigate } from "react-router";

import { Button } from "../../components/Button";
import { Notice } from "../../components/Feedback";
import { FieldError } from "../../components/Field";
import { Hero, Screen, Steps } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useAppInfo } from "../../lib/appInfo";
import { PhotoSlot } from "./PhotoSlot";
import { useReg } from "./RegisterFlow";

export default function IdPhotoStep() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { data, update } = useReg();
  const info = useAppInfo();
  const isPassport = data.idType === "passport";
  const [front, setFront] = useState(false);
  const [back, setBack] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = isPassport ? front : front && back; // national ID needs both sides

  const submit = () => {
    if (!ready) {
      setError(t("val.photos"));
      return;
    }
    update({ photosDone: true, kycSkipped: false });
    navigate("/register/selfie");
  };
  const skip = () => {
    update({ photosDone: true, kycSkipped: true });
    navigate("/register/selfie");
  };

  return (
    <Screen>
      <Hero back="/register/identity" title={t("reg.idphoto.title")} sub={t("reg.idphoto.sub")}>
        <Steps step={6} />
      </Hero>
      <div className="pad-x grow">
        <div className="photo-grid">
          <PhotoSlot label={isPassport ? t("reg.idphoto.passport") : t("reg.idphoto.front")}
                     facing="environment" onChange={setFront} onError={setError} />
          {!isPassport && (
            <PhotoSlot label={t("reg.idphoto.back")} facing="environment" onChange={setBack} onError={setError} />
          )}
        </div>
        <FieldError error={error} />
        <Notice>{t("reg.idphoto.privacy")}</Notice>
        <div className="bottom-actions">
          <Button onClick={submit} disabled={!ready}>{t("common.continue")}</Button>
          {info?.allow_kyc_skip && <Button variant="plain" onClick={skip}>{t("reg.kyc.skip")}</Button>}
        </div>
      </div>
    </Screen>
  );
}
