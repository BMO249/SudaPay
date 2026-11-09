/* Settings: change the PIN and change the password (bottom sheets). */
import { useState } from "react";

import { authApi } from "../../api/endpoints";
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

export function ChangePinSheet({ open, onClose }: Props) {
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
