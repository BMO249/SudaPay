/* Shops: collect a payment.
   1 type the amount   2 scan the customer's "Pay at shop" code   3 done (receipt). */
import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { newClientRef } from "../../api/client";
import { qrApi } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { QrScanner } from "../../components/QrScanner";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { money } from "../../lib/format";
import { AmountInput } from "./Send";
import { useHistoryStep } from "../../lib/useHistoryStep";

export default function Collect() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const [amount, setAmount] = useState("");
  const [step, setStep] = useHistoryStep(["amount", "scan"] as const); // the phone's Back button = one step back
  const [error, setError] = useState<string | null>(null);
  const clientRef = useRef(newClientRef());

  const charge = useCallback(async (payload: string) => {
    setError(null);
    try {
      const tx = await qrApi.collect({ payload, amount }, clientRef.current);
      navigate(`/tx/${tx.transaction_id}`, { replace: true, state: { fresh: true, tx } });
    } catch (e) {
      setError(errText(e));
      clientRef.current = newClientRef(); // a new try is a new request
    }
  }, [amount, errText, navigate]);

  if (step === "scan") {
    return (
      <Screen>
        <Hero title={t("collect.scanTitle", { amount: money(amount) })} sub={t("collect.scanSub")} />
        <div className="pad-x grow">
          <button type="button" className="back dark" onClick={() => { setError(null); setStep("amount"); }}>
            <Icon name="arrl" className="flip-rtl" /> {t("collect.changeAmount")}
          </button>
          <QrScanner onCode={charge} error={error} label={t("collect.title")} />
        </div>
      </Screen>
    );
  }

  return (
    <Screen>
      <Hero back="/home" title={t("collect.title")} sub={t("collect.sub")} />
      <div className="pad-x grow">
        <AmountInput label={t("collect.amount")} value={amount} onChange={setAmount} />
        <div className="bottom-actions">
          <Button icon="scan" disabled={!(Number(amount) >= 1)} onClick={() => setStep("scan")}>{t("collect.next")}</Button>
        </div>
      </div>
    </Screen>
  );
}
