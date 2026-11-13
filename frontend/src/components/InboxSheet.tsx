/* SudaPay messages in a sheet ON TOP of the current step.
   The user reads the code here and taps "Use this code" (or copies it) without leaving
   the page, so nothing typed on the step is lost. New messages appear by themselves. */
import { useEffect, useState } from "react";

import { smsApi } from "../api/endpoints";
import type { SmsMessage } from "../api/types";
import { useI18n } from "../i18n/I18nProvider";
import { useErrorText } from "../lib/errors";
import { isMobile, time } from "../lib/format";
import { Button } from "./Button";
import { Sheet, useToast } from "./Feedback";
import { FieldError, PhoneField } from "./Field";
import { Icon } from "./Icon";

type Props = {
  open: boolean;
  onClose: () => void;
  phone?: string;                 // unknown (forgot password by email): the user types it here
  onCode: (code: string) => void; // "Use this code"
};

const codeIn = (body: string) => body.match(/\b(\d{6})\b/)?.[1] ?? null;

export function InboxSheet({ open, onClose, phone: given, onCode }: Props) {
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const [typed, setTyped] = useState("");
  const [phone, setPhone] = useState(given ?? "");
  const [messages, setMessages] = useState<SmsMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (given) setPhone(given); }, [given]);

  // while open: load now, then every 3 seconds
  useEffect(() => {
    if (!open || !phone) return;
    let stop = false;
    const load = () => smsApi.inbox(phone)
      .then((list) => { if (!stop) { setMessages(list.filter((m) => m.direction === "out").slice(0, 6)); setError(null); } })
      .catch((e) => { if (!stop) setError(errText(e)); });
    load();
    const id = window.setInterval(load, 3000);
    return () => { stop = true; window.clearInterval(id); };
  }, [open, phone, errText]);

  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(code); toast(t("common.copied"), "ok"); } catch { /* not allowed: "Use this code" still works */ }
  };

  return (
    <Sheet open={open} onClose={onClose} label={t("inbox.title")}>
      <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}><Icon name="sms" /> {t("inbox.title")}</h2>
      {!phone ? (
        <>
          <PhoneField label={t("inbox.phone")} value={typed} onChange={setTyped} onEnter={() => isMobile(typed) && setPhone(typed)} />
          <div className="bottom-actions" style={{ marginTop: 14 }}>
            <Button disabled={!isMobile(typed)} onClick={() => setPhone(typed)}>{t("inbox.open")}</Button>
          </div>
        </>
      ) : (
        <div className="inbox-list" aria-live="polite">
          <FieldError error={error} />
          {messages === null ? <div className="spin sm" style={{ margin: "18px auto" }} />
            : messages.length === 0 ? <p className="small muted">{t("inbox.empty")}</p>
            : messages.map((m) => {
              const code = codeIn(m.body);
              return (
                <div key={m.sms_id} className="inbox-msg">
                  <p dir="auto">{m.body}</p>
                  <div className="inbox-row">
                    <span className="small muted">{time(m.created_at, lang)}</span>
                    {code && (
                      <span style={{ display: "flex", gap: 8 }}>
                        <button type="button" className="chip" onClick={() => copy(code)}>{t("common.copy")}</button>
                        <button type="button" className="chip on" onClick={() => { onCode(code); onClose(); }}>
                          {t("inbox.use")} <span className="mono" dir="ltr">{code}</span>
                        </button>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      )}
      <Button variant="plain" onClick={onClose}>{t("common.close")}</Button>
    </Sheet>
  );
}
