import { useState } from "react";
import { useNavigate } from "react-router";

import { ApiError } from "../../api/client";
import { authApi } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { Notice } from "../../components/Feedback";
import { PhoneField } from "../../components/Field";
import { Hero, Screen, Steps } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { isSudanMobile } from "../../lib/format";
import { useReg } from "./RegisterFlow";

export default function PhoneStep() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const { data, update } = useReg();
  const [phone, setPhone] = useState(data.phone);
  const [error, setError] = useState<string | null>(null);
  const [taken, setTaken] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setTaken(false);
    if (!isSudanMobile(phone)) {
      setError(t("val.phone"));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await authApi.requestOtp(phone, lang);
      update({ phone, otpSentAt: Date.now(), registrationToken: "" });
      navigate("/register/otp");
    } catch (e) {
      // a code was sent less than a minute ago: just continue to the code screen
      if (e instanceof ApiError && e.code === "OTP_TOO_SOON" && data.phone === phone && data.otpSentAt) {
        navigate("/register/otp");
        return;
      }
      if (e instanceof ApiError && e.code === "PHONE_TAKEN") setTaken(true);
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Hero back="/privacy" title={t("reg.phone.title")} sub={t("reg.phone.sub")}>
        <Steps step={1} />
      </Hero>
      <div className="pad-x grow">
        <PhoneField label={t("reg.phone.label")} value={phone} onChange={setPhone} error={error} autoFocus onEnter={submit} />
        {taken && (
          <Notice>
            <button type="button" className="btn plain" style={{ padding: 0, minHeight: 0, marginTop: 0, width: "auto" }}
                    onClick={() => navigate("/login")}>{t("login.button")}</button>
          </Notice>
        )}
        <div className="bottom-actions">
          <Button loading={busy} onClick={submit} disabled={phone.length < 9}>{t("reg.phone.send")}</Button>
        </div>
      </div>
    </Screen>
  );
}
