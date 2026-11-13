/* Pay bills: choose category and biller, enter account/meter and amount, PIN. */
import { useRef, useState } from "react";
import { useNavigate } from "react-router";

import { newClientRef } from "../../api/client";
import { billsApi, walletApi } from "../../api/endpoints";
import type { Biller } from "../../api/types";
import { Button } from "../../components/Button";
import { EmptyState, PageLoading } from "../../components/Feedback";
import { Field, FieldError } from "../../components/Field";
import { Icon } from "../../components/Icon";
import type { IconName } from "../../components/Icon";
import { PinConfirm } from "../../components/PinConfirm";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import type { TKey } from "../../i18n/en";
import { digitsOnly, money } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { AmountInput } from "../app/Send";
import { useHistoryStep } from "../../lib/useHistoryStep";

const CATS: { key: Biller["category"]; icon: IconName; label: TKey }[] = [
  { key: "electricity", icon: "bolt", label: "bills.cat.electricity" },
  { key: "water", icon: "drop", label: "bills.cat.water" },
  { key: "internet", icon: "wifi", label: "bills.cat.internet" },
  { key: "tv", icon: "tv", label: "bills.cat.tv" },
];
export const CAT_ICON: Record<string, IconName> = { electricity: "bolt", water: "drop", internet: "wifi", tv: "tv", telecom: "phone" };

export default function Bills() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const [cat, setCat] = useState<Biller["category"]>("electricity");
  const [biller, setBiller] = useState<Biller | null>(null);
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [refError, setRefError] = useState<string | null>(null);
  const [step, setStep] = useHistoryStep(["list", "form", "pin"] as const); // the phone's Back button = one step back
  const clientRef = useRef(newClientRef());
  const { data: billers, loading } = useLoad(() => billsApi.billers(), []);
  const { data: wallet } = useLoad(() => walletApi.get(), []);

  const name = (b: Biller) => (lang === "ar" ? b.name_ar : b.name_en);
  const label = (b: Biller) => (lang === "ar" ? b.reference_label_ar : b.reference_label_en);

  const review = () => {
    if (!biller) return;
    if (!new RegExp(biller.reference_pattern).test(reference)) {
      setRefError(t("errors.BILL_REFERENCE_INVALID", { label: label(biller) }));
      return;
    }
    setRefError(null);
    setStep("pin");
  };

  const pay = async (pin: string) => {
    const tx = await billsApi.pay({ biller_code: biller!.code, reference, amount, pin }, clientRef.current);
    navigate(`/tx/${tx.transaction_id}`, { replace: true, state: { fresh: true, tx } });
  };

  if (step === "pin" && biller) {
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => setStep("form")}><Icon name="arrl" className="flip-rtl" /> {t("common.back")}</button>
        <PinConfirm
          sub={t("bills.payTo", { name: name(biller) })}
          summary={
            <div className="receipt">
              <div className="r"><span>{label(biller)}</span><b className="mono">{reference}</b></div>
              <div className="r"><span>{t("tx.amount")}</span><b><span className="mono">{money(amount)}</span> {t("common.sdg")}</b></div>
            </div>
          }
          onSubmit={pay}
        />
      </Screen>
    );
  }

  if (step === "form" && biller) {
    const n = Number(amount);
    const tooMuch = wallet ? n > Number(wallet.balance) : false;
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => setStep("list")}><Icon name="arrl" className="flip-rtl" /> {t("common.back")}</button>
        <div className="card" style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="av r"><Icon name={CAT_ICON[biller.category] ?? "receipt"} /></div>
          <h2>{name(biller)}</h2>
        </div>
        <Field label={label(biller)} value={reference} dir="ltr" inputMode="numeric" autoFocus
               onChange={(e) => { setReference(digitsOnly(e.target.value, 20)); setRefError(null); }} error={refError} />
        <AmountInput label={t("bills.amount")} value={amount} onChange={setAmount} />
        {wallet && <p className="small muted" style={{ textAlign: "center", marginTop: 8 }}>{t("send.available", { amount: money(wallet.balance) })}</p>}
        <FieldError error={tooMuch ? t("send.notEnough") : null} />
        <div className="bottom-actions">
          <Button disabled={!reference || !(n >= 1) || tooMuch} onClick={review}>{t("send.review")}</Button>
        </div>
      </Screen>
    );
  }

  const list = (billers ?? []).filter((b) => b.category === cat);
  return (
    <Screen>
      <Hero back="/home" title={t("bills.title")}>
        <div className="tabs" style={{ overflowX: "auto" }}>
          {CATS.map((c) => (
            <button type="button" key={c.key} className={cat === c.key ? "on" : ""} onClick={() => setCat(c.key)}>{t(c.label)}</button>
          ))}
        </div>
      </Hero>
      <div className="pad-x" style={{ marginTop: 16 }}>
        <div className="sec-title" style={{ margin: "0 0 8px" }}><h2>{t("bills.choose")}</h2></div>
        {loading && <PageLoading />}
        {!loading && list.length === 0 && <EmptyState icon="receipt" title={t("act.empty")} />}
        <div className="list">
          {list.map((b) => (
            <button type="button" key={b.code} className="tx" onClick={() => { setBiller(b); setReference(""); setStep("form"); }}>
              <div className="av r"><Icon name={CAT_ICON[b.category] ?? "receipt"} /></div>
              <div><div className="who">{name(b)}</div><div className="when">{label(b)}</div></div>
              <span className="chev"><Icon name="chevr" className="flip-rtl" size={17} /></span>
            </button>
          ))}
        </div>
      </div>
    </Screen>
  );
}
