/* Step 7: create the PIN, type it again, then create the account (step 8). */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { ApiError } from "../../api/client";
import { authApi } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { FieldError } from "../../components/Field";
import { PinPad } from "../../components/PinPad";
import { Hero, Screen, Steps } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { isWeakPin } from "../../lib/validate";
import { useReg } from "./RegisterFlow";

export default function PinStep() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const { data } = useReg();
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);

  // a page reload forgot the password (it is never stored): type it again on the details step
  useEffect(() => {
    if (!data.password) navigate("/register/personal", { replace: true, state: { needPassword: true } });
  }, [data.password, navigate]);

  const fail = (msg: string) => {
    setError(msg);
    setShake(true);
    setTimeout(() => setShake(false), 450);
    setPin("");
  };

  const createAccount = async (finalPin: string) => {
    setBusy(true);
    try {
      const res = await authApi.register({
        registration_token: data.registrationToken,
        email_token: data.emailToken,
        kyc_skipped: data.kycSkipped,
        full_name: data.fullName,
        email: data.email,
        date_of_birth: data.dob,
        password: data.password,
        nationality: data.nationality,
        id_type: data.idType as "national_id" | "passport",
        pin: finalPin,
        language: lang,
      });
      navigate("/register/done", { replace: true, state: { auth: res } }); // "your wallet is ready"
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError) {
        if (e.code === "REGISTRATION_EXPIRED") return navigate("/register/phone", { replace: true });
        if (e.code === "EMAIL_TAKEN" || e.code === "VALIDATION_ERROR") return navigate("/register/personal", { replace: true });
      }
      setFirst(null);
      fail(errText(e));
    }
  };

  const onComplete = (value: string) => {
    if (first === null) {
      if (isWeakPin(value)) return fail(t("reg.pin.weak"));
      setError(null);
      setFirst(value);
      setPin("");
      return;
    }
    if (value !== first) {
      setFirst(null);
      return fail(t("reg.pin.mismatch"));
    }
    createAccount(value);
  };

  const confirming = first !== null;
  return (
    <Screen>
      <Hero
        back={data.kycSkipped ? "/register/selfie" : "/register/verified"}
        onBack={confirming ? () => { setFirst(null); setPin(""); setError(null); } : undefined}
        title={confirming ? t("reg.pin.confirmTitle") : t("reg.pin.title")}
        sub={confirming ? t("reg.pin.confirmSub") : t("reg.pin.sub")}
      >
        <Steps step={8} />
      </Hero>
      <div className="pad-x grow">
        {busy ? (
          <div className="page-loading" style={{ flexDirection: "column" }}>
            <div className="spin" />
            <p className="sub">{t("reg.pin.creating")}</p>
          </div>
        ) : (
          <>
            <PinPad value={pin} onChange={(v) => { setPin(v); if (v) setError(null); }} onComplete={onComplete} error={shake} />
            <FieldError error={error} />
            {confirming && (
              <Button variant="plain" onClick={() => { setFirst(null); setPin(""); }}>{t("common.back")}</Button>
            )}
          </>
        )}
      </div>
    </Screen>
  );
}
