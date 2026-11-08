/* The PIN step used before every payment.
   onSubmit gets the PIN and does the payment. If it fails, the error is
   shown here (wrong PIN shakes the dots and shows the tries left). */
import { useRef, useState } from "react";
import type { ReactNode } from "react";

import { ApiError } from "../api/client";
import { useI18n } from "../i18n/I18nProvider";
import { useErrorText } from "../lib/errors";
import { FieldError } from "./Field";
import { PinPad } from "./PinPad";

type Props = {
  title?: string;
  sub?: ReactNode;
  summary?: ReactNode; // e.g. a receipt box with the amount
  onSubmit: (pin: string) => Promise<void>;
};

export function PinConfirm({ title, sub, summary, onSubmit }: Props) {
  const { t } = useI18n();
  const errText = useErrorText();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [shake, setShake] = useState(false);
  const sending = useRef(false);

  const submit = async (value: string) => {
    if (sending.current) return; // never send the same payment twice
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(value);
    } catch (e) {
      setError(errText(e));
      setPin("");
      if (e instanceof ApiError && (e.code === "PIN_INVALID" || e.code === "PIN_LOCKED")) {
        setShake(true);
        setTimeout(() => setShake(false), 450);
      }
      if (e instanceof ApiError && (e.code === "PIN_LOCKED" || e.code === "WALLET_FROZEN")) setLocked(true);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="grow">
      <h1 className="h-acc">{title ?? t("send.confirmTitle")}</h1>
      {sub && <p className="sub">{sub}</p>}
      {summary}
      {busy ? (
        <div className="page-loading" style={{ flexDirection: "column", gap: 8 }}>
          <div className="spin" />
          <p className="sub">{t("pin.processing")}</p>
        </div>
      ) : (
        <>
          <PinPad value={pin} onChange={(v) => { setPin(v); if (v) setError(null); }} onComplete={submit}
                  error={shake} disabled={locked} />
          <FieldError error={error} />
        </>
      )}
    </div>
  );
}
