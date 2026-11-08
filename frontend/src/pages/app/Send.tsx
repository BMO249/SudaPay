/* Send money by phone: 1 phone -> 2 amount + note -> 3 PIN -> receipt.
   One page with three steps, so the data stays in one place. */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { newClientRef } from "../../api/client";
import { transferApi, usersApi, walletApi } from "../../api/endpoints";
import type { Recipient } from "../../api/types";
import { Button } from "../../components/Button";
import { Notice } from "../../components/Feedback";
import { Field, FieldError, PhoneField } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { PinConfirm } from "../../components/PinConfirm";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { cleanAmount, initials, isSudanMobile, money, prettyPhone } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";

const QUICK_AMOUNTS = ["500", "1000", "2000", "5000"];

export function AmountInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { t } = useI18n();
  return (
    <div className="card amount-box">
      <label className="cur" htmlFor="amount">{label}</label>
      <input id="amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={value}
             onChange={(e) => onChange(cleanAmount(e.target.value))} aria-describedby="amount-cur" />
      <div id="amount-cur" className="cur">{t("common.sdg")}</div>
      <div className="chips">
        {QUICK_AMOUNTS.map((a) => (
          <button type="button" key={a} className={`chip ${value === a ? "on" : ""}`} onClick={() => onChange(a)}>{money(a).replace(".00", "")}</button>
        ))}
      </div>
    </div>
  );
}

export default function Send() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();
  const errText = useErrorText();
  const initialPhone = (location.state as { phone?: string } | null)?.phone ?? "";

  const [step, setStep] = useState<"phone" | "amount" | "pin">("phone");
  const [phone, setPhone] = useState(initialPhone);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const clientRef = useRef(newClientRef()); // same id for retries of this payment

  const { data: recents } = useLoad(() => transferApi.recentRecipients(), []);
  const { data: wallet } = useLoad(() => walletApi.get(), []);

  const lookup = async (p = phone) => {
    if (!isSudanMobile(p)) {
      setPhoneError(t("val.phone"));
      return;
    }
    setPhoneError(null);
    setLooking(true);
    try {
      setRecipient(await usersApi.lookup(p));
      setPhone(p);
      setStep("amount");
    } catch (e) {
      setPhoneError(errText(e));
    } finally {
      setLooking(false);
    }
  };

  // opened with a phone (from "recent" or a request): look it up at once
  useEffect(() => {
    if (initialPhone) lookup(initialPhone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const review = () => {
    const n = Number(amount);
    if (!amount || !(n >= 1)) return setAmountError(t("send.min"));
    if (wallet && n > Number(wallet.balance)) return setAmountError(t("send.notEnough"));
    setAmountError(null);
    setStep("pin");
  };

  const pay = async (pin: string) => {
    const tx = await transferApi.sendByPhone({ phone, amount, pin, note: note.trim() }, clientRef.current);
    navigate(`/tx/${tx.transaction_id}`, { replace: true, state: { fresh: true, tx } });
  };

  // ---------- step 3: PIN ----------
  if (step === "pin" && recipient) {
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => setStep("amount")}>
          <Icon name="arrl" className="flip-rtl" /> {t("common.back")}
        </button>
        <PinConfirm
          sub={t("send.confirmSub", { amount: money(amount), name: recipient.full_name })}
          summary={
            <div className="receipt">
              <div className="r"><span>{t("tx.to")}</span><b>{recipient.full_name}</b></div>
              <div className="r"><span>{t("settings.phone")}</span><b className="mono">{prettyPhone(recipient.phone_local)}</b></div>
              <div className="r"><span>{t("tx.amount")}</span><b><span className="mono">{money(amount)}</span> {t("common.sdg")}</b></div>
              {note.trim() && <div className="r"><span>{t("tx.note")}</span><b>{note.trim()}</b></div>}
            </div>
          }
          onSubmit={pay}
        />
      </Screen>
    );
  }

  // ---------- step 2: amount ----------
  if (step === "amount" && recipient) {
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => setStep("phone")}>
          <Icon name="arrl" className="flip-rtl" /> {t("common.back")}
        </button>
        <span className="badge" style={{ alignSelf: "flex-start" }}><Icon name="check" /> {t("send.found")}</span>
        <div className="card" style={{ padding: "4px 16px", marginTop: 8 }}>
          <div className="tx" style={{ border: "none" }}>
            <div className="av g">{initials(recipient.full_name)}</div>
            <div>
              <div className="who">{recipient.full_name}</div>
              <div className="when mono">{prettyPhone(recipient.phone_local)}</div>
            </div>
            {recipient.is_merchant && <span className="badge grey" style={{ marginInlineStart: "auto" }}><Icon name="store" />{t("send.merchant")}</span>}
          </div>
        </div>

        <AmountInput label={t("send.amount")} value={amount} onChange={(v) => { setAmount(v); setAmountError(null); }} />
        {wallet && <p className="small muted" style={{ textAlign: "center", marginTop: 8 }}>{t("send.available", { amount: money(wallet.balance) })}</p>}
        <FieldError error={amountError} />
        <Field label={<>{t("send.note")} <span className="muted">({t("common.optional")})</span></>}
               value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("send.notePh")} maxLength={140} />
        <Notice>{t("send.checkNote")}</Notice>
        <div className="bottom-actions">
          <Button onClick={review} disabled={!amount}>{t("send.review")}</Button>
        </div>
      </Screen>
    );
  }

  // ---------- step 1: phone ----------
  return (
    <Screen nav>
      <Hero back="/home" title={t("send.title")}>
        <div className="tabs">
          <button type="button" className="on">{t("send.tabSend")}</button>
          <button type="button" onClick={() => navigate("/receive")}>{t("send.tabReceive")}</button>
        </div>
      </Hero>
      <div className="pad-x grow">
        <PhoneField label={t("send.toPhone")} value={phone} onChange={(v) => { setPhone(v); setPhoneError(null); }}
                    error={phoneError} onEnter={() => lookup()} autoFocus={!initialPhone} />

        {recents && recents.length > 0 && (
          <>
            <div className="sec-title" style={{ margin: "22px 0 8px" }}><h2>{t("send.recent")}</h2></div>
            <div className="list">
              {recents.map((r) => (
                <button type="button" key={r.phone_local} className="tx" onClick={() => lookup(r.phone_local)} disabled={looking}>
                  <div className="av g">{initials(r.full_name)}</div>
                  <div>
                    <div className="who">{r.full_name}</div>
                    <div className="when mono">{prettyPhone(r.phone_local)}</div>
                  </div>
                  <span className="chev"><Icon name="chevr" className="flip-rtl" size={17} /></span>
                </button>
              ))}
            </div>
          </>
        )}
        <div className="bottom-actions">
          <Button loading={looking} onClick={() => lookup()} disabled={phone.length < 9}>{t("common.continue")}</Button>
          <p className="small muted" style={{ textAlign: "center", marginTop: 10 }}>
            <Link to="/requests" style={{ color: "var(--red)", fontWeight: 600 }}>{t("svc.request")}</Link>
          </p>
        </div>
      </div>
    </Screen>
  );
}

