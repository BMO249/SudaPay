/* Split a bill equally. Each person gets a request for their share. */
import { useState } from "react";
import { useNavigate } from "react-router";

import { requestsApi } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { useToast } from "../../components/Feedback";
import { Field, FieldError, PhoneField } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { isSudanMobile, money, prettyPhone } from "../../lib/format";
import { AmountInput } from "../app/Send";

export default function SplitBill() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const [total, setTotal] = useState("");
  const [phones, setPhones] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [includeMe, setIncludeMe] = useState(true);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = () => {
    if (!isSudanMobile(draft)) return setError(t("val.phone"));
    if (phones.includes(draft)) return setError(t("split.already"));
    if (phones.length >= 10) return setError(t("errors.SPLIT_TOO_MANY"));
    setPhones([...phones, draft]);
    setDraft("");
    setError(null);
  };

  const people = phones.length + (includeMe ? 1 : 0);
  // same rule as the server: round down to the cent
  const share = people && Number(total) > 0 ? Math.floor((Number(total) / people) * 100) / 100 : 0;

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const reqs = await requestsApi.split({ phones, total_amount: total, include_me: includeMe, note: note.trim() });
      toast(t("split.sent", { n: reqs.length }), "ok");
      navigate("/requests?box=outgoing", { replace: true });
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Hero back="/requests" title={t("split.title")} />
      <div className="pad-x grow">
        <AmountInput label={t("split.total")} value={total} onChange={setTotal} />

        <div className="field"><span className="label">{t("split.people")}</span></div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <PhoneField label={<span className="sr-only">{t("split.addPh")}</span>} value={draft} onChange={setDraft} onEnter={add} />
          </div>
          <Button variant="green" icon="plus" style={{ width: "auto", marginTop: 0, marginBottom: 0, minHeight: 50 }} onClick={add}>{t("split.add")}</Button>
        </div>
        <div className="chips" style={{ justifyContent: "flex-start", marginTop: 12 }}>
          {phones.map((p) => (
            <span key={p} className="chip on" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {prettyPhone(p)}
              <button type="button" onClick={() => setPhones(phones.filter((x) => x !== p))} aria-label={t("common.delete")}
                      style={{ background: "none", border: "none", color: "inherit", display: "flex" }}><Icon name="x" size={14} /></button>
            </span>
          ))}
        </div>
        <label className="switch-row">
          <input type="checkbox" checked={includeMe} onChange={(e) => setIncludeMe(e.target.checked)} />
          <span>{t("split.includeMe")}</span>
        </label>
        <Field label={<>{t("send.note")} <span className="muted">({t("common.optional")})</span></>} value={note}
               onChange={(e) => setNote(e.target.value)} placeholder={t("req.notePh")} maxLength={140} />
        {share > 0 && phones.length > 0 && (
          <div className="notice ok"><Icon name="split" /><div>{t("split.each", { amount: money(share) })}</div></div>
        )}
        <FieldError error={error} />
        <div className="bottom-actions">
          <Button loading={busy} disabled={!phones.length || !(share >= 1)} onClick={send}>{t("split.send", { n: phones.length })}</Button>
        </div>
      </div>
    </Screen>
  );
}
