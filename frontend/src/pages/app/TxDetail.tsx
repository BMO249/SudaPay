/* One transaction: success screen right after paying, or details from history.
   Receipt can be downloaded as an image or shared. */
import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";

import { txApi } from "../../api/endpoints";
import type { TransactionDetail } from "../../api/types";
import { Button } from "../../components/Button";
import { PageLoading, useToast } from "../../components/Feedback";
import { Icon } from "../../components/Icon";
import { BackButton, Screen } from "../../components/Screen";
import { TxAvatar } from "../../components/TxRow";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { fullDate, money, prettyPhone, signedMoney } from "../../lib/format";
import { downloadBlob, receiptPng, shareOrDownload } from "../../lib/receipt";
import { useLoad } from "../../lib/useLoad";

export default function TxDetail() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { t, lang, dir } = useI18n();
  const errText = useErrorText();
  const state = useLocation().state as { fresh?: boolean; tx?: TransactionDetail } | null;
  const fresh = !!state?.fresh;
  const { data: loaded, error, loading } = useLoad(() => (state?.tx ? Promise.resolve(state.tx) : txApi.get(id)), [id]);
  const [busy, setBusy] = useState(false);
  const tx = loaded;

  if (loading && !tx) return <Screen><PageLoading /></Screen>;
  if (!tx) {
    return (
      <Screen className="pad-x">
        <BackButton dark />
        <div className="empty"><p>{errText(error)}</p></div>
      </Screen>
    );
  }

  const outgoing = tx.direction === "out";
  const sms = tx.type === "sms_transfer";
  const rows: [string, string][] = [
    [t("tx.type"), t(`tx.${tx.type}`)],
    [t("tx.from"), `${tx.sender_name}${tx.type === "cash_reload" ? "" : "  " + prettyPhone(tx.sender_phone)}`],
    // people show their number too; billers and agents only their name
    [t("tx.to"), ["phone_transfer", "qr_payment", "sms_transfer", "request_payment"].includes(tx.type)
      ? `${tx.receiver_name}  ${prettyPhone(tx.receiver_phone)}` : tx.receiver_name],
    [t("tx.amount"), `${money(tx.amount)} ${t("common.sdg")}`],
  ];
  if (Number(tx.fee) > 0) {
    rows.push([t("tx.fee"), `${money(tx.fee)} ${t("common.sdg")}`]);
    if (!outgoing) rows.push([t("tx.received"), `${money(tx.net_amount)} ${t("common.sdg")}`]);
  }
  rows.push([t("tx.date"), fullDate(tx.created_at, lang)]);
  rows.push([t("tx.status"), t(`tx.${tx.status}`)]);
  if (tx.note && !tx.note.startsWith("Token: ")) rows.push([t("tx.note"), tx.note]); // the token has its own box
  if (tx.balance_after) rows.push([t("tx.balanceAfter"), `${money(tx.balance_after)} ${t("common.sdg")}`]);
  rows.push([t("tx.reference"), tx.reference]);

  const makePng = () => receiptPng(tx, rows, {
    title: t("tx.receiptTitle"), amountLabel: t("tx.amount"), status: t(`tx.${tx.status}`), footer: t("tx.receiptFooter"),
  }, dir === "rtl");

  const download = async () => {
    setBusy(true);
    try { downloadBlob(await makePng(), `SudaPay-${tx.reference}.png`); } finally { setBusy(false); }
  };
  const share = async () => {
    setBusy(true);
    try {
      const how = await shareOrDownload(await makePng(), `SudaPay-${tx.reference}.png`,
        t("tx.shareText", { ref: tx.reference, amount: money(tx.amount) }));
      if (how === "downloaded") toast(t("common.done"), "ok");
    } finally { setBusy(false); }
  };

  const successTitle = !outgoing ? t("tx.successIn") : tx.type === "phone_transfer" || sms ? t("tx.successSent") : t("tx.successPaid");

  return (
    <Screen className="pad-x">
      {fresh ? (
        <div style={{ textAlign: "center", marginTop: 26 }}>
          <div className="icon-circle ok success-pop"><Icon name="check" /></div>
          <h1>{successTitle}</h1>
          <p className={`mono big-amount ${tx.direction}`}>{signedMoney(tx.amount, tx.direction)} <small>{t("common.sdg")}</small></p>
        </div>
      ) : (
        <>
          <BackButton dark />
          <h1 className="h-acc">{t("tx.details")}</h1>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 16 }}>
            <TxAvatar tx={tx} />
            <div>
              <div style={{ fontWeight: 700 }}>{tx.counterpart_name}</div>
              <div className="small muted">{t(`tx.${tx.direction}`)} · {t(`tx.${tx.type}`)}</div>
            </div>
            <div className={`mono big-amount ${tx.direction}`} style={{ marginInlineStart: "auto", fontSize: 20, margin: 0 }}>
              {signedMoney(tx.amount, tx.direction)}
            </div>
          </div>
        </>
      )}

      {tx.note?.startsWith("Token: ") && (
        <div className="token-box">
          <span>{t("bills.token")}</span>
          <b className="mono">{tx.note.slice(7)}</b>
          <small>{t("bills.tokenHint")}</small>
        </div>
      )}

      <div className="receipt">
        {rows.map(([k, v]) => (
          <div className="r" key={k}>
            <span>{k}</span>
            <b className={k === t("tx.reference") ? "mono" : ""}
               style={k === t("tx.status") ? { color: "var(--green)" } : undefined}>{v}</b>
          </div>
        ))}
      </div>
      {fresh && outgoing && <p className="sub" style={{ textAlign: "center" }}>{t("tx.notified")}</p>}

      <div className="bottom-actions">
        <div className="row2">
          <Button variant="ghost" icon="download" loading={busy} onClick={download}>{t("tx.receipt")}</Button>
          <Button variant="green" icon="share" disabled={busy} onClick={share}>{t("common.share")}</Button>
        </div>
        {fresh && <Button onClick={() => navigate("/home", { replace: true })}>{t("tx.backHome")}</Button>}
      </div>
    </Screen>
  );
}
