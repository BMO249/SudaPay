import { useState } from "react";
import { useNavigate } from "react-router";

import { Button } from "../../components/Button";
import { FieldError } from "../../components/Field";
import { Hero, Screen, Steps } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { PhotoSlot } from "./PhotoSlot";
import { useReg } from "./RegisterFlow";

export default function SelfieStep() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { update } = useReg();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Screen>
      <Hero back="/register/id-photo" title={t("reg.selfie.title")} sub={t("reg.selfie.sub")}>
        <Steps step={6} />
      </Hero>
      <div className="pad-x grow">
        <div className="photo-grid single">
          <PhotoSlot label={t("reg.selfie.take")} facing="user" round onChange={setDone} onError={setError} />
        </div>
        <FieldError error={error} />
        <div className="bottom-actions">
          <Button disabled={!done} onClick={() => { update({ selfieDone: true }); navigate("/register/verifying"); }}>
            {t("common.continue")}
          </Button>
        </div>
      </div>
    </Screen>
  );
}
