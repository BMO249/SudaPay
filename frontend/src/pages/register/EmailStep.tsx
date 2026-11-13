/* Registration: confirm the email with a 6-digit code sent to it.
   The server gives back an email token; the last step sends it with the new account. */
import { useEffect, useRef, useState } from "react";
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

const CODE_SECONDS = 600;
const RESEND_SECONDS = 30;

export default function EmailStep() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const { data, update } = useReg();
  const sentForThisEmail = data.emailFor === data.email && data.emailSentAt > 0;
  const since = sentForThisEmail ? Math.floor((Date.now() - data.emailSentAt) / 1000) : CODE_SECONDS;
  const [expiresLeft, restartExpiry] = useCountdown(Math.max(0, CODE_SECONDS - since));
  const [resendLeft, restartResend] = useCountdown(Math.max(0, RESEND_SECONDS - since));
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [delivered, setDelivered] = useState(true);
  const [inbox, setInbox] = useState(false);
  // came back to this step after the email was confirmed: no new code, just continue
  const confirmed = !!data.emailToken && data.emailFor === data.email;
  const started = useRef(false);   // after the first send, a new send shows "code sent"
  const requested = useRef(false); // the first send happens once, even if React runs the effect twice

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const r = await authApi.emailRequest(data.registrationToken, data.email, lang);
      setDelivered(r.email_sent);
      update({ emailFor: data.email, emailSentAt: Date.now(), emailToken: "" });
      restartExpiry(CODE_SECONDS);
      restartResend(RESEND_SECONDS);
      setCode("");
      if (started.current) toast(t("reg.otp.sent"), "ok");
    } catch (e) {
      setError(errText(e));
    } finally {
      setSending(false);
      started.current = true;
    }
  };

  // the first time on this page (or after changing the email): send the code
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    if (!sentForThisEmail && !confirmed) void send();
    else started.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async (value = code) => {
    setBusy(true);
    setError(null);
    try {
      const r = await authApi.emailVerify(data.registrationToken, data.email, value);
      update({ emailToken: r.email_token, emailFor: data.email });
      navigate("/register/identity");
    } catch (e) {
      setError(errText(e));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Hero back="/register/personal" title={t("reg.email.title")} sub={t("reg.email.sub", { email: data.email })}>
        <Steps step={4} />
      </Hero>
      <div className="pad-x grow">
        {confirmed ? (
          <>
            <Notice kind="ok">{t("reg.email.confirmed")}</Notice>
            <div className="bottom-actions">
              <Button onClick={() => navigate("/register/identity")}>{t("common.continue")}</Button>
              <Button variant="plain" onClick={() => navigate("/register/personal")}>{t("reg.email.change")}</Button>
            </div>
          </>
        ) : (<>
        <OtpInput value={code} error={!!error}
                  onChange={(v) => { setCode(v); setError(null); if (v.length === 6 && !busy) verify(v); }} />
        <FieldError error={error} />
        <p className="small muted" style={{ textAlign: "center", marginTop: 10 }}>
          {expiresLeft > 0 ? t("reg.otp.expiresIn", { time: mmss(expiresLeft) }) : t("reg.otp.expired")}
        </p>
        {/* the same code is always in SudaPay messages too: nobody waits for an email */}
        <Notice>
          {delivered ? `${t("reg.email.spam")} ${t("reg.email.inMessages")}` : t("reg.email.notSent")}{" "}
          <button type="button" className="link" onClick={() => setInbox(true)} style={{ fontWeight: 700 }}>
            {t("reg.otp.openSim")} <Icon name="sms" size={14} className="inline" />
          </button>
        </Notice>
        <div className="bottom-actions">
          <Button loading={busy} onClick={() => verify()} disabled={code.length !== 6}>{t("reg.otp.verify")}</Button>
          <Button variant="ghost" loading={sending} disabled={resendLeft > 0} onClick={send}>
            {resendLeft > 0 ? t("reg.otp.resendIn", { seconds: resendLeft }) : t("reg.otp.resend")}
          </Button>
          <Button variant="plain" onClick={() => navigate("/register/personal")}>{t("reg.email.change")}</Button>
        </div>
        </>)}
      </div>
      <InboxSheet open={inbox} onClose={() => setInbox(false)} phone={data.phone}
                  onCode={(c) => { setCode(c); setError(null); verify(c); }} />
    </Screen>
  );
}
