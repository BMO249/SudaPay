/* Settings: change the PIN and change the password (bottom sheets). */
import { useState } from "react";

import { authApi, smsApi } from "../../api/endpoints";
import { useAuth } from "../../auth/AuthProvider";
import { Button } from "../../components/Button";
import { Sheet, useToast } from "../../components/Feedback";
import { Field, FieldError, PasswordField } from "../../components/Field";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { digitsOnly } from "../../lib/format";
import { checkPassword, isWeakPin } from "../../lib/validate";

type Props = { open: boolean; onClose: () => void };

function PinField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label} type="password" inputMode="numeric" autoComplete="off" className="mono"
           value={value} onChange={(e) => onChange(digitsOnly(e.target.value, 6))} />
  );
}

export function ChangePinSheet({ open, onClose, onForgot }: Props & { onForgot: () => void }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => { setCurrent(""); setNext(""); setAgain(""); setError(null); onClose(); };

  const save = async () => {
    if (current.length !== 6 || next.length !== 6) return setError(t("val.required"));
    if (isWeakPin(next)) return setError(t("reg.pin.weak"));
    if (next !== again) return setError(t("reg.pin.mismatch"));
    setBusy(true);
    setError(null);
    try {
      await authApi.changePin(current, next);
      toast(t("security.pinDone"), "ok");
      close();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={close} label={t("security.changePin")}>
      <h2>{t("security.changePin")}</h2>
      <PinField label={t("security.currentPin")} value={current} onChange={setCurrent} />
      <button type="button" className="link" style={{ padding: "0 0 6px" }} onClick={() => { close(); onForgot(); }}>{t("security.forgotPin")}</button>
      <PinField label={t("security.newPin")} value={next} onChange={setNext} />
      <PinField label={t("reg.pin.confirmTitle")} value={again} onChange={setAgain} />
      <FieldError error={error} />
      <Button loading={busy} onClick={save}>{t("security.save")}</Button>
      <Button variant="plain" onClick={close}>{t("common.cancel")}</Button>
    </Sheet>
  );
}

export function ChangePasswordSheet({ open, onClose }: Props) {
  const { t } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => { setCurrent(""); setNext(""); setAgain(""); setError(null); onClose(); };

  const save = async () => {
    if (!current) return setError(t("val.required"));
    const bad = checkPassword(next);
    if (bad) return setError(t(bad));
    if (next !== again) return setError(t("val.passwordMatch"));
    setBusy(true);
    setError(null);
    try {
      await authApi.changePassword(current, next);
      toast(t("security.passwordDone"), "ok");
      close();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={close} label={t("security.changePassword")}>
      <h2>{t("security.changePassword")}</h2>
      <PasswordField label={t("security.currentPassword")} value={current} autoComplete="current-password"
                     onChange={(e) => setCurrent(e.target.value)} />
      <PasswordField label={t("security.newPassword")} value={next} autoComplete="new-password"
                     onChange={(e) => setNext(e.target.value)} hint={t("reg.personal.passwordHint")} />
      <PasswordField label={t("reg.personal.confirm")} value={again} autoComplete="new-password"
                     onChange={(e) => setAgain(e.target.value)} />
      <FieldError error={error} />
      <Button loading={busy} onClick={save}>{t("security.save")}</Button>
      <Button variant="plain" onClick={close}>{t("common.cancel")}</Button>
    </Sheet>
  );
}

/* Delete my account (Google Play and the App Store require this in the app).
   The balance must be 0 first. Money records stay for the law, without name and phone. */
export function DeleteAccountSheet({ open, onClose, onDeleted }: Props & { onDeleted: () => void }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => { setPassword(""); setPin(""); setError(null); onClose(); };

  const remove = async () => {
    if (!password || pin.length !== 6) return setError(t("val.required"));
    setBusy(true);
    setError(null);
    try {
      await authApi.deleteAccount(password, pin);
      onDeleted();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={close} label={t("delete.title")}>
      <h2>{t("delete.title")}</h2>
      <p className="small muted" style={{ lineHeight: 1.7, marginTop: 6 }}>{t("delete.text")}</p>
      <PasswordField label={t("security.currentPassword")} value={password} autoComplete="current-password"
                     onChange={(e) => setPassword(e.target.value)} />
      <PinField label={t("forgot.pin")} value={pin} onChange={setPin} />
      <FieldError error={error} />
      <Button loading={busy} onClick={remove} style={{ background: "var(--red)" }}>{t("delete.confirm")}</Button>
      <Button variant="plain" onClick={close}>{t("common.cancel")}</Button>
    </Sheet>
  );
}

/* Forgot PIN: 1) the password  2) a 6-digit code (email + SudaPay messages)  3) a new PIN.
   Two proofs, so someone holding an unlocked phone cannot change the PIN. */
export function ForgotPinSheet({ open, onClose }: Props) {
  const { t } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const [step, setStep] = useState<"password" | "code">("password");
  const [password, setPassword] = useState("");
  const [hint, setHint] = useState<{ sent: boolean; email: string } | null>(null);
  const [code, setCode] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();

  // the same code is in SudaPay messages: bring it here without leaving the sheet
  const codeFromMessages = () => run(async () => {
    if (!user) return;
    const list = await smsApi.inbox(user.phone_local);
    const found = list.find((m) => m.direction === "out" && /\b\d{6}\b/.test(m.body));
    const c = found?.body.match(/\b(\d{6})\b/)?.[1];
    if (c) setCode(c); else setError(t("inbox.empty"));
  });

  const close = () => {
    setStep("password"); setPassword(""); setHint(null); setCode(""); setNext(""); setAgain(""); setError(null);
    onClose();
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  };

  const sendCode = () => {
    if (!password) return setError(t("val.required"));
    run(async () => {
      const r = await authApi.pinForgot(password);
      setHint({ sent: r.email_sent, email: r.email_hint });
      setStep("code");
    });
  };

  const save = () => {
    if (code.length !== 6 || next.length !== 6) return setError(t("val.required"));
    if (isWeakPin(next)) return setError(t("reg.pin.weak"));
    if (next !== again) return setError(t("reg.pin.mismatch"));
    run(async () => {
      await authApi.pinReset(code, next);
      toast(t("security.pinDone"), "ok");
      close();
    });
  };

  return (
    <Sheet open={open} onClose={close} label={t("security.forgotPin")}>
      <h2>{t("security.forgotPin")}</h2>
      {step === "password" ? (
        <>
          <p className="small muted" style={{ lineHeight: 1.7, marginTop: 6 }}>{t("security.forgotPinText")}</p>
          <PasswordField label={t("security.currentPassword")} value={password} autoComplete="current-password"
                         onChange={(e) => setPassword(e.target.value)} />
          <FieldError error={error} />
          <Button loading={busy} onClick={sendCode}>{t("forgot.send")}</Button>
        </>
      ) : (
        <>
          <p className="small muted" style={{ lineHeight: 1.7, marginTop: 6 }}>
            {hint?.sent ? t("security.codeSentEmail", { email: hint.email }) : t("security.codeSentSms")}
          </p>
          <PinField label={t("security.code")} value={code} onChange={setCode} />
          <button type="button" className="link" style={{ padding: "6px 0" }} onClick={codeFromMessages}>{t("security.codeFromMessages")}</button>
          <PinField label={t("security.newPin")} value={next} onChange={setNext} />
          <PinField label={t("reg.pin.confirmTitle")} value={again} onChange={setAgain} />
          <FieldError error={error} />
          <Button loading={busy} onClick={save}>{t("security.save")}</Button>
          <Button variant="ghost" onClick={() => { setStep("password"); setCode(""); setError(null); }}>{t("common.back")}</Button>
        </>
      )}
      <Button variant="plain" onClick={close}>{t("common.cancel")}</Button>
    </Sheet>
  );
}
