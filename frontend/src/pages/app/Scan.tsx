/* Scan a QR with the camera and pay (My QR of a person, or a shop QR).
   The camera part is the shared QrScanner component. */
import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { newClientRef } from "../../api/client";
import { qrApi, walletApi } from "../../api/endpoints";
import type { QrResolveOut } from "../../api/types";
import { Button } from "../../components/Button";
import { Notice } from "../../components/Feedback";
import { FieldError } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { PinConfirm } from "../../components/PinConfirm";
import { QrScanner } from "../../components/QrScanner";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { money } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { AmountInput } from "./Send";
import { useHistoryStep } from "../../lib/useHistoryStep";

export default function Scan() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const [payload, setPayload] = useState<string | null>(null);
  const [info, setInfo] = useState<QrResolveOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [step, setStep] = useHistoryStep(["scan", "confirm", "pin"] as const); // the phone's Back button = one step back
  const clientRef = useRef(newClientRef());
  const { data: wallet } = useLoad(() => walletApi.get(), []);

  // a QR was found: ask the server who it belongs to
  const check = useCallback(async (text: string) => {
    setError(null);
    try {
      const res = await qrApi.resolve(text);
      setPayload(text);
      setInfo(res);
      setAmount(res.amount ?? "");
      setStep("confirm");
    } catch (e) {
      setError(errText(e));
    }
  }, [errText, setStep]);

  const pay = async (pin: string) => {
    const tx = await qrApi.pay({ payload: payload!, amount: info?.amount ? null : amount, pin }, clientRef.current);
    navigate(`/tx/${tx.transaction_id}`, { replace: true, state: { fresh: true, tx } });
  };

  // ---------- PIN ----------
  if (step === "pin" && info) {
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => setStep("confirm")}>
          <Icon name="arrl" className="flip-rtl" /> {t("common.back")}
        </button>
        <PinConfirm sub={t("scan.payingSub", { amount: money(amount), name: info.name })} onSubmit={pay} />
      </Screen>
    );
  }

  // ---------- confirm ----------
  if (step === "confirm" && info) {
    const n = Number(amount);
    const tooMuch = wallet ? n > Number(wallet.balance) : false;
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => { setStep("scan"); setInfo(null); }}>
          <Icon name="arrl" className="flip-rtl" /> {t("scan.again")}
        </button>
        <span className="badge" style={{ alignSelf: "flex-start" }}><Icon name="check" /> {t("scan.valid")}</span>
        <h1 className="h-acc">{t("scan.confirm")}</h1>
        <div className="receipt">
          <div className="r"><span>{t("scan.payTo")}</span><b>{info.is_merchant && <Icon name="store" size={15} className="inline" />} {info.name}</b></div>
          {info.amount && <div className="r"><span>{t("tx.amount")}</span><b><span className="mono">{money(info.amount)}</span> {t("common.sdg")}</b></div>}
        </div>
        {info.amount ? (
          <Notice>{t("scan.fixedAmount")}</Notice>
        ) : (
          <AmountInput label={t("send.amount")} value={amount} onChange={setAmount} />
        )}
        {wallet && <p className="small muted" style={{ textAlign: "center", marginTop: 8 }}>{t("send.available", { amount: money(wallet.balance) })}</p>}
        <FieldError error={tooMuch ? t("send.notEnough") : null} />
        <div className="bottom-actions">
          <Button disabled={!(n >= 1) || tooMuch} onClick={() => setStep("pin")}>{t("send.review")}</Button>
        </div>
      </Screen>
    );
  }

  // ---------- scan ----------
  return (
    <Screen nav>
      <Hero back="/home" title={t("scan.title")} sub={t("scan.sub")} />
      <div className="pad-x grow">
        <QrScanner onCode={check} error={error} label={t("scan.title")} />
      </div>
    </Screen>
  );
}
