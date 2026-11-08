/* Transaction history with filters and "load more". */
import { useEffect, useState } from "react";

import { txApi } from "../../api/endpoints";
import type { TransactionItem, TxType } from "../../api/types";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/Feedback";
import { Hero, Screen } from "../../components/Screen";
import { TxRow, TxSkeleton } from "../../components/TxRow";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";

const TYPES: TxType[] = ["phone_transfer", "qr_payment", "cash_reload", "bill_payment", "airtime_topup", "sms_transfer", "request_payment"];

export default function Activity() {
  const { t } = useI18n();
  const errText = useErrorText();
  const [direction, setDirection] = useState<"in" | "out" | null>(null);
  const [type, setType] = useState<TxType | null>(null);
  const [items, setItems] = useState<TransactionItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = async (before: string | null, reset: boolean) => {
    setLoading(true);
    try {
      const page = await txApi.list({ limit: 20, before, direction, type });
      setItems((old) => (reset ? page.items : [...old, ...page.items]));
      setNext(page.next_before);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(null, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direction, type]);

  return (
    <Screen nav>
      <Hero back="/home" title={t("act.title")}>
        <div className="tabs">
          <button type="button" className={direction === null ? "on" : ""} onClick={() => setDirection(null)}>{t("act.all")}</button>
          <button type="button" className={direction === "in" ? "on" : ""} onClick={() => setDirection("in")}>{t("act.in")}</button>
          <button type="button" className={direction === "out" ? "on" : ""} onClick={() => setDirection("out")}>{t("act.out")}</button>
        </div>
      </Hero>

      <div className="chip-scroll pad-x" role="toolbar">
        <button type="button" className={`chip ${type === null ? "on" : ""}`} onClick={() => setType(null)}>{t("act.all")}</button>
        {TYPES.map((x) => (
          <button type="button" key={x} className={`chip ${type === x ? "on" : ""}`} onClick={() => setType(x)}>{t(`tx.${x}`)}</button>
        ))}
      </div>

      <div className="pad-x" style={{ marginTop: 12 }}>
        <div className="list">
          {items.map((tx) => <TxRow key={tx.transaction_id} tx={tx} />)}
          {loading && <TxSkeleton rows={items.length ? 2 : 6} />}
          {!loading && !error && items.length === 0 && (
            <EmptyState icon="activity" title={t("act.empty")} text={t("act.emptyText")} />
          )}
          {error ? (
            <div className="empty">
              <p>{errText(error)}</p>
              <Button variant="ghost" icon="refresh" onClick={() => load(null, true)}>{t("common.retry")}</Button>
            </div>
          ) : null}
        </div>
        {next && !loading && <Button variant="ghost" onClick={() => load(next, false)}>{t("act.loadMore")}</Button>}
        {!next && !loading && items.length > 10 && <p className="small muted" style={{ textAlign: "center", marginTop: 14 }}>{t("act.end")}</p>}
      </div>
    </Screen>
  );
}
