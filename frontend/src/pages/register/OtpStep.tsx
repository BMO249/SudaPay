import { useState } from "react";
import { useNavigate } from "react-router";

import { authApi } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { Notice, useToast } from "../../components/Feedback";
import { FieldError } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { InboxSheet } from "../../components/InboxSheet";
import { OtpInput } from "../../components/OtpInput";
import { Hero, Screen, Steps } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { mmss, useCountdown } from "../../lib/useCountdown";
import { useReg } from "./RegisterFlow";

const OTP_SECONDS = 300;
const RESEND_SECONDS = 30;

/** 0912345678 -> "+249 91• ••• •678", +601160714902 -> "+60 11• ••• •902" (hide the middle) */
function maskPhone(phone: string) {
  const malaysia = phone.startsWith("+60");
  const d = malaysia ? phone.slice(3) : phone.replace(/^0/, "");
  // ⁦...⁩ = keep the number left-to-right inside Arabic text
  return `⁦${malaysia ? "+60" : "+249"} ${d.slice(0, 2)}• ••• •${d.slice(-3)}⁩`;
}

export default function OtpStep() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const { data, update } = useReg();
  const [since] = useState(() => Math.floor((Date.now() - data.otpSentAt) / 1000)); // seconds since the code was sent
  const [expiresLeft, restartExpiry] = useCountdown(Math.max(0, OTP_SECONDS - since));
  const [resendLeft, restartResend] = useCountdown(Math.max(0, RESEND_SECONDS - since));
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [inbox, setInbox] = useState(false);
  const confirmed = !!data.registrationToken; // came back to this step after it was done

  const verify = async (value = code) => {
    if (value.length !== 6) {
      setError(t("val.otp"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await authApi.verifyOtp(data.phone, value);
      update({ registrationToken: res.registration_token });
      navigate("/register/personal");
    } catch (e) {
      setError(errText(e));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError(null);
    try {
      await authApi.requestOtp(data.phone, lang);
      update({ otpSentAt: Date.now() });
      restartExpiry(OTP_SECONDS);
      restartResend(RESEND_SECONDS);
      setCode("");
      toast(t("reg.otp.sent"), "ok");
    } catch (e) {
      setError(errText(e));
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen>
      <Hero back="/register/phone" title={t("reg.otp.title")} sub={t("reg.otp.sub", { phone: maskPhone(data.phone) })}>
        <Steps step={2} />
      </Hero>
      <div className="pad-x grow">
        {confirmed ? (
          <>
            <Notice kind="ok">{t("reg.otp.confirmed")}</Notice>
            <div className="bottom-actions">
              <Button onClick={() => navigate("/register/personal")}>{t("common.continue")}</Button>
              <Button variant="plain" onClick={() => { update({ registrationToken: "" }); navigate("/register/phone"); }}>
                {t("reg.otp.changePhone")}
              </Button>
            </div>
          </>
        ) : (<>
        <OtpInput
          value={code}
          error={!!error}
          onChange={(v) => {
            setCode(v);
            setError(null);
            if (v.length === 6 && !busy) verify(v); // verify as soon as 6 digits are typed
          }}
        />
        <FieldError error={error} />
        <p className="small muted" style={{ textAlign: "center", marginTop: 10 }}>
          {expiresLeft > 0 ? t("reg.otp.expiresIn", { time: mmss(expiresLeft) }) : t("reg.otp.expired")}
        </p>

        <Notice>
          {t("reg.otp.simHint")}{" "}
          <button type="button" className="link" onClick={() => setInbox(true)} style={{ fontWeight: 700 }}>
            {t("reg.otp.openSim")} <Icon name="sms" size={14} className="inline" />
          </button>
        </Notice>

        <div className="bottom-actions">
          <Button loading={busy} onClick={() => verify()} disabled={code.length !== 6}>{t("reg.otp.verify")}</Button>
          <Button variant="ghost" loading={resending} disabled={resendLeft > 0} onClick={resend}>
            {resendLeft > 0 ? t("reg.otp.resendIn", { seconds: resendLeft }) : t("reg.otp.resend")}
          </Button>
          <Button variant="plain" onClick={() => navigate("/register/phone")}>{t("reg.otp.changePhone")}</Button>
        </div>
        </>)}
      </div>
      <InboxSheet open={inbox} onClose={() => setInbox(false)} phone={data.phone}
                  onCode={(c) => { setCode(c); setError(null); verify(c); }} />
    </Screen>
  );
}
