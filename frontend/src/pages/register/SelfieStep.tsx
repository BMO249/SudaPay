import { useState } from "react";
import { useNavigate } from "react-router";

import { Button } from "../../components/Button";
import { FieldError } from "../../components/Field";
import { Hero, Screen, Steps } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useAppInfo } from "../../lib/appInfo";
import { PhotoSlot } from "./PhotoSlot";
import { useReg } from "./RegisterFlow";

export default function SelfieStep() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { data, update } = useReg();
  const info = useAppInfo();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Screen>
      <Hero back="/register/id-photo" title={t("reg.selfie.title")} sub={t("reg.selfie.sub")}>
        <Steps step={7} />
      </Hero>
      <div className="pad-x grow">
        <div className="photo-grid single">
          <PhotoSlot label={t("reg.selfie.take")} facing="user" round onChange={setDone} onError={setError} />
        </div>
        <FieldError error={error} />
        <div className="bottom-actions">
          <Button disabled={!done} onClick={() => {
            update({ selfieDone: true });
            // the ID photos were skipped: nothing to compare, go on to the PIN
            navigate(data.kycSkipped ? "/register/pin" : "/register/verifying");
          }}>
            {t("common.continue")}
          </Button>
          {info?.allow_kyc_skip && (
            <Button variant="plain" onClick={() => { update({ selfieDone: true, kycSkipped: true }); navigate("/register/pin"); }}>
              {t("reg.kyc.skip")}
            </Button>
          )}
        </div>
      </div>
    </Screen>
  );
}
