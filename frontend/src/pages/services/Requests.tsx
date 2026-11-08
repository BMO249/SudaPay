/* Money requests: what others ask me to pay, and what I asked for.
   Also the "new request" form. */
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { requestsApi } from "../../api/endpoints";
import type { MoneyRequest } from "../../api/types";
import { Button } from "../../components/Button";
import { EmptyState, PageLoading, Sheet, useToast } from "../../components/Feedback";
import { Field, PhoneField } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { PinConfirm } from "../../components/PinConfirm";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { fullDate, initials, isSudanMobile, money, prettyPhone } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { AmountInput } from "../app/Send";

const STATUS_CLASS: Record<MoneyRequest["status"], string> = {
  pending: "", paid: "", declined: "red", cancelled: "grey", expired: "grey",
};

export default function Requests() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const box = params.get("box") === "outgoing" ? "outgoing" : "incoming";
  const { data, loading, reload } = useLoad(() => requestsApi.list(box), [box]);
  const [paying, setPaying] = useState<MoneyRequest | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ phone: "", amount: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); toast(msg, "ok"); reload(true); } catch (e) { toast(errText(e), "error"); }
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await requestsApi.create({ phone: form.phone, amount: form.amount, note: form.note.trim() });
      toast(t("req.sent", { name: r.counterpart_name }), "ok");
      setCreating(false);
      setForm({ phone: "", amount: "", note: "" });
      setParams({ box: "outgoing" });
      reload(true);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  if (paying) {
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => setPaying(null)}><Icon name="arrl" className="flip-rtl" /> {t("common.back")}</button>
        <PinConfirm
          sub={t("req.payingSub", { amount: money(paying.amount), name: paying.counterpart_name })}
          summary={paying.note ? <div className="receipt"><div className="r"><span>{t("tx.note")}</span><b>{paying.note}</b></div></div> : undefined}
          onSubmit={async (pin) => {
            const tx = await requestsApi.pay(paying.request_id, pin);
            navigate(`/tx/${tx.transaction_id}`, { replace: true, state: { fresh: true, tx } });
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <Hero back="/home" title={t("req.title")}>
        <div className="tabs">
          <button type="button" className={box === "incoming" ? "on" : ""} onClick={() => setParams({ box: "incoming" })}>{t("req.incoming")}</button>
          <button type="button" className={box === "outgoing" ? "on" : ""} onClick={() => setParams({ box: "outgoing" })}>{t("req.outgoing")}</button>
        </div>
      </Hero>
      <div className="pad-x grow">
        <div className="row2">
          <Button icon="request" onClick={() => setCreating(true)}>{t("req.new")}</Button>
          <Link to="/requests/split" className="btn ghost" style={{ marginTop: 12 }}><Icon name="split" /> <span>{t("req.split")}</span></Link>
        </div>

        <div style={{ marginTop: 16 }}>
          {loading && !data && <PageLoading />}
          {data && data.length === 0 && (
            <EmptyState icon="request" title={t("req.empty")} text={box === "incoming" ? t("req.emptyIn") : t("req.emptyOut")} />
          )}
          {data?.map((r) => (
            <div key={r.request_id} className="card req-card">
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div className={`av ${box === "incoming" ? "r" : "g"}`}>{initials(r.counterpart_name)}</div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="who" style={{ fontWeight: 700 }}>{r.counterpart_name}</div>
                  <div className="small muted mono">{prettyPhone(r.counterpart_phone)}</div>
                </div>
                <div style={{ textAlign: "end" }}>
                  <div className="mono" style={{ fontWeight: 700 }}>{money(r.amount)}</div>
                  <span className={`badge ${STATUS_CLASS[r.status]}`}>{t(`req.status.${r.status}`)}</span>
                </div>
              </div>
              {r.note && <p className="small" style={{ marginTop: 10 }}>"{r.note}"</p>}
              {r.status === "pending" && <p className="small muted" style={{ marginTop: 6 }}>{t("req.expires", { date: fullDate(r.expires_at, lang) })}</p>}
              {r.status === "pending" && box === "incoming" && (
                <div className="row2">
                  <Button variant="ghost" onClick={() => act(() => requestsApi.decline(r.request_id), t("req.declined"))}>{t("req.decline")}</Button>
                  <Button variant="green" onClick={() => setPaying(r)}>{t("req.pay")}</Button>
                </div>
              )}
              {r.status === "pending" && box === "outgoing" && (
                <Button variant="plain" icon="x" onClick={() => act(() => requestsApi.cancel(r.request_id), t("req.cancelled"))}>{t("req.cancel")}</Button>
              )}
              {r.status === "paid" && r.transaction_id && (
                <Link to={`/tx/${r.transaction_id}`} className="small" style={{ color: "var(--red)", fontWeight: 600, display: "inline-block", marginTop: 10 }}>{t("tx.receipt")}</Link>
              )}
            </div>
          ))}
        </div>
      </div>

      <Sheet open={creating} onClose={() => setCreating(false)} label={t("req.new")}>
        <h2>{t("req.new")}</h2>
        <PhoneField label={t("req.phone")} value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
        <AmountInput label={t("send.amount")} value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
        <Field label={<>{t("send.note")} <span className="muted">({t("common.optional")})</span></>} value={form.note}
               onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder={t("req.notePh")} maxLength={140} error={error} />
        <Button loading={busy} disabled={!isSudanMobile(form.phone) || !(Number(form.amount) >= 1)} onClick={create}>{t("req.send")}</Button>
      </Sheet>
    </Screen>
  );
}
