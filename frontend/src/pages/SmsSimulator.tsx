/* SMS Simulator: acts like a basic phone that sends SMS to SudaPay (shortcode 7000).
   The same page shows the registration OTP codes sent to that number.
   Works without logging in, like a real phone. Only for the demo:
   the backend turns it off with SMS_SIMULATOR_ENABLED=false. */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";

import { smsApi } from "../api/endpoints";
import type { SmsMessage } from "../api/types";
import { useAuth } from "../auth/AuthProvider";
import { Button } from "../components/Button";
import { Notice, useToast } from "../components/Feedback";
import { PhoneField } from "../components/Field";
import { Icon } from "../components/Icon";
import { Hero, Screen } from "../components/Screen";
import { useI18n } from "../i18n/I18nProvider";
import { useErrorText } from "../lib/errors";
import { isMobile, prettyPhone, time } from "../lib/format";

export default function SmsSimulator() {
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get("phone") ?? "";
  const [draftPhone, setDraftPhone] = useState(fromUrl || user?.phone_local || "");
  // messages are private: a logged-in user always sees their own number
  const phone = user ? user.phone_local : fromUrl && isMobile(fromUrl) ? fromUrl : "";
  const [messages, setMessages] = useState<SmsMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shortcode, setShortcode] = useState("7000");
  const bottomRef = useRef<HTMLDivElement>(null);
  const count = useRef(0);

  useEffect(() => { smsApi.shortcode().then((r) => setShortcode(r.shortcode)).catch(() => {}); }, []);

  // live inbox: check for new messages every 3 seconds
  useEffect(() => {
    if (!phone) return;
    let stop = false;
    const load = async () => {
      try {
        const list = (await smsApi.inbox(phone)).slice().reverse(); // oldest first, like a phone
        if (stop) return;
        setMessages(list);
        setError(null);
        if (list.length !== count.current) {
          count.current = list.length;
          setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
        }
      } catch (e) {
        if (!stop) setError(errText(e));
      }
    };
    load();
    const id = window.setInterval(load, 3000);
    return () => { stop = true; window.clearInterval(id); };
  }, [phone, errText]);

  const open = () => {
    if (isMobile(draftPhone)) {
      count.current = 0;
      setMessages([]);
      setParams({ phone: draftPhone });
    }
  };

  const send = async (body = text) => {
    if (!body.trim()) return;
    setBusy(true);
    try {
      await smsApi.send(phone, body.trim());
      setText("");
      setMessages((await smsApi.inbox(phone)).slice().reverse());
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async (code: string) => {
    try { await navigator.clipboard.writeText(code); toast(t("common.copied"), "ok"); } catch { /* not allowed */ }
  };

  return (
    <Screen>
      <Hero back title={t("sms.title")} sub={t("sms.sub", { code: shortcode })} />
      <div className="pad-x grow">
        {!phone ? (
          <>
            <PhoneField label={t("sms.phone")} value={draftPhone} onChange={setDraftPhone} onEnter={open} autoFocus />
            <Button onClick={open} disabled={!isMobile(draftPhone)} icon="sms">{t("sms.open")}</Button>
            <div className="card">
              <h2>{t("sms.commands")}</h2>
              <dl className="cmd-list">
                <dt className="mono">{t("sms.c1")}</dt><dd>{t("sms.c1d")}</dd>
                <dt className="mono">{t("sms.c2")}</dt><dd>{t("sms.c2d")}</dd>
                <dt className="mono">{t("sms.c3")}</dt><dd>{t("sms.c3d")}</dd>
              </dl>
            </div>
          </>
        ) : (
          <div className="feature-phone">
            <div className="fp-top">
              <span className="mono">{prettyPhone(phone)}</span>
              {!user && <button type="button" className="fp-change" onClick={() => setParams({})}>{t("sms.change")}</button>}
            </div>
            <div className="fp-to">{t("sms.to", { code: shortcode })} · <span className="fp-live">● {t("sms.live")}</span></div>
            <div className="fp-screen" aria-live="polite">
              {messages.length === 0 && <p className="fp-empty">{t("sms.empty")}</p>}
              {messages.map((m) => {
                const otp = m.direction === "out" ? m.body.match(/\b(\d{6})\b/)?.[1] : undefined;
                return (
                  <div key={m.sms_id} className={`bubble ${m.direction === "in" ? "me" : "them"}`} dir="auto">
                    <div>{m.body}</div>
                    {otp && m.body.includes("SudaPay:") && /code|رمز/.test(m.body) && (
                      <button type="button" className="otp-copy" onClick={() => copyCode(otp)}>
                        <Icon name="copy" size={13} /> {t("sms.otp")} {otp}
                      </button>
                    )}
                    <small>{time(m.created_at, lang)}</small>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
            <div className="fp-quick">
              <button type="button" onClick={() => setText("BAL ")}>{t("sms.cmdBal")}</button>
              <button type="button" onClick={() => setText("SEND ")}>{t("sms.cmdSend")}</button>
              <button type="button" onClick={() => send("HELP")}>{t("sms.cmdHelp")}</button>
            </div>
            <form className="fp-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <input value={text} onChange={(e) => setText(e.target.value.toUpperCase().slice(0, 160))} dir="ltr"
                     placeholder={t("sms.typePh")} aria-label={t("sms.typePh")} autoCapitalize="characters" autoComplete="off" />
              <button type="submit" disabled={busy || !text.trim()} aria-label={t("sms.send")}><Icon name="send" /></button>
            </form>
          </div>
        )}
        {error && <Notice kind="error">{error}</Notice>}
        <Notice>{t("sms.security")}</Notice>
      </div>
    </Screen>
  );
}
