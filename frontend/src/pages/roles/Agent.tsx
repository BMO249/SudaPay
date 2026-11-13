/* Agent screen: issue Cash Reload vouchers after taking cash. */
import { useState } from "react";
import { Link } from "react-router";

import { reloadApi } from "../../api/endpoints";
import type { Voucher } from "../../api/types";
import { useAuth } from "../../auth/AuthProvider";
import { Button } from "../../components/Button";
import { PageLoading, Sheet, useToast } from "../../components/Feedback";
import { Icon } from "../../components/Icon";
import { PinConfirm } from "../../components/PinConfirm";
import { Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { fullDate, money } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { AmountInput } from "../app/Send";
import { useHistoryStep } from "../../lib/useHistoryStep";

export default function Agent() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const { user } = useAuth();
  const { data, loading, reload } = useLoad(() => reloadApi.agentSummary(), [], 15_000);
  const [amount, setAmount] = useState("");
  const [step, setStep] = useHistoryStep(["idle", "amount", "pin"] as const); // the phone's Back button = one step back
  const [issued, setIssued] = useState<Voucher | null>(null);

  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(code); toast(t("common.copied"), "ok"); } catch { /* not allowed */ }
  };

  if (step === "pin") {
    return (
      <Screen className="pad-x">
        <button type="button" className="back dark" onClick={() => setStep("amount")}><Icon name="arrl" className="flip-rtl" /> {t("common.back")}</button>
        <PinConfirm
          sub={t("agent.confirmSub", { amount: money(amount) })}
          onSubmit={async (pin) => {
            const v = await reloadApi.issue(amount, pin);
            setIssued(v);
            setAmount("");
            setStep("idle");
            reload(true);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <header className="hero">
        <div className="dash-top">
          <div>
            <div className="dash-hello">{t("agent.title")}</div>
            <div className="dash-name">{user?.full_name}</div>
          </div>
          <Link to="/settings" className="icon-btn" aria-label={t("settings.title")}><Icon name="settings" /></Link>
        </div>
        <div className="asset-lbl">{t("agent.float")}</div>
        <div className="asset-amt">{data ? <><small>{t("common.sdg")}</small> {money(data.float_balance)}</> : "…"}</div>
      </header>
      <div className="pad-x grow">
        {loading && !data && <PageLoading />}
        {data && (
          <div className="stats">
            <div className="stat"><span>{t("agent.outstanding")}</span><b className="mono">{money(data.outstanding)}</b></div>
            <div className="stat"><span>{t("agent.available")}</span><b className="mono" style={{ color: "var(--green)" }}>{money(data.available)}</b></div>
          </div>
        )}

        {step === "amount" ? (
          <div className="card">
            <h2>{t("agent.issue")}</h2>
            <p className="sub">{t("agent.issueSub")}</p>
            <AmountInput label={t("agent.amount")} value={amount} onChange={setAmount} />
            <div className="row2">
              <Button variant="ghost" onClick={() => setStep("idle")}>{t("common.cancel")}</Button>
              <Button disabled={!(Number(amount) >= 100)} onClick={() => setStep("pin")}>{t("common.continue")}</Button>
            </div>
          </div>
        ) : (
          <Button icon="plus" onClick={() => setStep("amount")}>{t("agent.issue")}</Button>
        )}

        <div className="sec-title" style={{ margin: "22px 0 8px" }}><h2>{t("agent.history")}</h2></div>
        <div className="list">
          {data?.vouchers.map((v) => (
            <div key={v.voucher_id} className="tx" style={{ cursor: "default" }}>
              <div className={`av ${v.status === "active" ? "g" : "k"}`}><Icon name="cash" /></div>
              <div style={{ minWidth: 0 }}>
                <div className="who mono">{v.serial_display}</div>
                <div className="when">{fullDate(v.created_at, lang)}</div>
              </div>
              <div style={{ marginInlineStart: "auto", textAlign: "end" }}>
                <div className="mono" style={{ fontWeight: 700 }}>{money(v.amount)}</div>
                <span className={`badge ${v.status === "active" ? "" : "grey"}`}>{t(`agent.status.${v.status}`)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Sheet open={!!issued} onClose={() => setIssued(null)} label={t("agent.issued")}>
        {issued && (
          <div style={{ textAlign: "center" }}>
            <div className="icon-circle ok"><Icon name="check" /></div>
            <h2>{t("agent.issued")}</h2>
            <p className="voucher-code mono">{issued.serial_display}</p>
            <p className="mono" style={{ fontSize: 22, fontWeight: 700 }}>{money(issued.amount)} <small>{t("common.sdg")}</small></p>
            <p className="sub">{t("agent.giveCode")}</p>
            <Button variant="green" icon="copy" onClick={() => copy(issued.serial_display)}>{t("agent.copy")}</Button>
            <Button variant="plain" onClick={() => setIssued(null)}>{t("common.done")}</Button>
          </div>
        )}
      </Sheet>
    </Screen>
  );
}
