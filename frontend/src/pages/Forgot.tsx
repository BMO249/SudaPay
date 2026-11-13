/* Forgot password in 3 steps:
   1 phone -> a code is sent by SMS
   2 the code -> a short reset token
   3 PIN + new password (the code proves the phone, the PIN proves the person)
   The steps are kept in sessionStorage, so opening "SudaPay messages" and coming back keeps them. */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { authApi } from "../api/endpoints";
import { Button } from "../components/Button";
import { Notice, useToast } from "../components/Feedback";
import { Field, FieldError, PasswordField, PhoneField } from "../components/Field";
import { Icon } from "../components/Icon";
import { InboxSheet } from "../components/InboxSheet";
import { OtpInput } from "../components/OtpInput";
import { Hero, Screen } from "../components/Screen";
import { useI18n } from "../i18n/I18nProvider";
import { useErrorText } from "../lib/errors";
import { digitsOnly, isMobile } from "../lib/format";
import { session } from "../lib/storage";
import { checkEmail, checkPassword } from "../lib/validate";

const KEY = "sp.forgot";
type State = { step: "phone" | "code" | "new" | "emailCode"; phone: string; token: string; email?: string };

function load(): State {
  try {
    return { step: "phone", phone: "", token: "", ...JSON.parse(session.get(KEY) ?? "{}") };
  } catch {
    return { step: "phone", phone: "", token: "" };
  }
}

export default function Forgot() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const [st, setSt] = useState<State>(load);
  const [code, setCode] = useState("");
  const [inbox, setInbox] = useState(false);
  const [pin, setPin] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState<"sms" | "email">("sms");
  const [email, setEmail] = useState("");

  useEffect(() => { session.set(KEY, JSON.stringify(st)); }, [st]);

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () => {
    if (!isMobile(st.phone)) return setError(t("val.phone"));
    run(async () => {
      await authApi.forgot(st.phone);
      setSt({ ...st, step: "code" });
    });
  };

  const verify = (c = code) => run(async () => {
    const r = st.step === "emailCode"
      ? await authApi.forgotEmailVerify(st.email ?? "", c)
      : await authApi.forgotVerify(st.phone, c);
    setSt({ ...st, step: "new", token: r.reset_token });
  });

  const save = () => {
    if (pin.length !== 6) return setError(t("forgot.pin"));
    const bad = checkPassword(password);
    if (bad) return setError(t(bad));
    if (password !== confirm) return setError(t("val.passwordMatch"));
    run(async () => {
      await authApi.resetPassword(st.token, pin, password);
      session.remove(KEY);
      toast(t("forgot.done"), "ok");
      navigate("/login", { replace: true });
    });
  };

  const sendEmail = () => {
    const bad = checkEmail(email);
    if (bad) return setError(t(bad));
    run(async () => {
      await authApi.forgotEmail(email.trim());
      setCode("");
      setSt({ ...st, step: "emailCode", email: email.trim() }); // same answer for every email (privacy)
    });
  };

  const restart = () => { setCode(""); setError(null); setSt({ step: "phone", phone: st.phone, token: "" }); };

  if (st.step === "code" || st.step === "emailCode") {
    const byEmail = st.step === "emailCode";
    return (
      <Screen>
        <Hero title={t("forgot.codeTitle")} sub={byEmail ? t("forgot.emailCodeSub", { email: st.email ?? "" }) : t("forgot.codeSub")} />
        <div className="pad-x grow">
          <OtpInput value={code} error={!!error}
                    onChange={(v) => { setCode(v); setError(null); if (v.length === 6 && !busy) verify(v); }} />
          <FieldError error={error} />
          {byEmail ? (
            <Notice>
              {t("reg.email.spam")} {t("reg.email.inMessages")}{" "}
              <button type="button" className="link" onClick={() => setInbox(true)} style={{ fontWeight: 700 }}>
                {t("reg.otp.openSim")} <Icon name="sms" size={14} className="inline" />
              </button>
            </Notice>
          ) : (
            <Notice>
              {t("reg.otp.simHint")}{" "}
              <button type="button" className="link" onClick={() => setInbox(true)} style={{ fontWeight: 700 }}>
                {t("reg.otp.openSim")} <Icon name="sms" size={14} className="inline" />
              </button>
            </Notice>
          )}
          <div className="bottom-actions">
            <Button loading={busy} disabled={code.length !== 6} onClick={() => verify()}>{t("forgot.verify")}</Button>
            <Button variant="plain" onClick={restart}>{t("reg.otp.changePhone")}</Button>
          </div>
        </div>
        <InboxSheet open={inbox} onClose={() => setInbox(false)} phone={byEmail ? undefined : st.phone}
                    onCode={(c) => { setCode(c); setError(null); verify(c); }} />
      </Screen>
    );
  }

  if (st.step === "new") {
    return (
      <Screen>
        <Hero title={t("forgot.newTitle")} sub={t("forgot.newSub")} />
        <div className="pad-x grow">
          <Field label={t("forgot.pin")} type="password" inputMode="numeric" autoComplete="off" value={pin}
                 onChange={(e) => setPin(digitsOnly(e.target.value, 6))} className="mono" />
          <PasswordField label={t("security.newPassword")} value={password} autoComplete="new-password"
                         onChange={(e) => setPassword(e.target.value)} hint={t("reg.personal.passwordHint")} />
          <PasswordField label={t("reg.personal.confirm")} value={confirm} autoComplete="new-password"
                         onChange={(e) => setConfirm(e.target.value)} />
          <FieldError error={error} />
          <div className="bottom-actions">
            <Button loading={busy} onClick={save}>{t("forgot.save")}</Button>
            <Button variant="plain" onClick={restart}>{t("common.back")}</Button>
          </div>
        </div>
      </Screen>
    );
  }

  return (
    <Screen>
      <Hero back="/login" title={t("forgot.title")} sub={t("forgot.phoneSub")} />
      <div className="pad-x grow">
        <div className="seg" style={{ marginBottom: 14 }}>
          <button type="button" className={method === "sms" ? "on" : ""} onClick={() => { setMethod("sms"); setError(null); }}>{t("forgot.bySms")}</button>
          <button type="button" className={method === "email" ? "on" : ""} onClick={() => { setMethod("email"); setError(null); }}>{t("forgot.byEmail")}</button>
        </div>
        {method === "sms" ? (
          <PhoneField label={t("reg.phone.label")} value={st.phone} autoFocus onEnter={sendCode}
                      onChange={(v) => { setSt({ ...st, phone: v }); setError(null); }} error={error} />
        ) : (
          <Field label={t("reg.personal.email")} type="email" dir="ltr" autoComplete="email" value={email}
                 onChange={(e) => { setEmail(e.target.value); setError(null); }}
                 onKeyDown={(e) => e.key === "Enter" && sendEmail()} error={error} />
        )}
        <div className="bottom-actions">
          <Button loading={busy} onClick={method === "sms" ? sendCode : sendEmail}>{method === "sms" ? t("forgot.send") : t("forgot.sendEmail")}</Button>
        </div>
      </div>
    </Screen>
  );
}
