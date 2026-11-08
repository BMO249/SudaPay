/* One transaction in a list: avatar, name, date + type, signed amount. */
import { Link } from "react-router";

import type { TransactionItem, TxType } from "../api/types";
import { useI18n } from "../i18n/I18nProvider";
import { initials, shortDate, signedMoney } from "../lib/format";
import { Icon } from "./Icon";
import type { IconName } from "./Icon";

const TYPE_ICON: Partial<Record<TxType, IconName>> = {
  cash_reload: "cash",
  bill_payment: "receipt",
  airtime_topup: "phone",
  sms_transfer: "sms",
};

export function TxAvatar({ tx }: { tx: Pick<TransactionItem, "type" | "direction" | "counterpart_name" | "counterpart_is_merchant"> }) {
  const icon = TYPE_ICON[tx.type] ?? (tx.counterpart_is_merchant ? "store" : null);
  if (icon) return <div className="av k"><Icon name={icon} /></div>;
  return <div className={`av ${tx.direction === "in" ? "g" : "r"}`}>{initials(tx.counterpart_name)}</div>;
}

export function TxRow({ tx }: { tx: TransactionItem }) {
  const { t, lang } = useI18n();
  const when = shortDate(tx.created_at, lang, { today: t("common.today"), yesterday: t("common.yesterday") });
  return (
    <Link to={`/tx/${tx.transaction_id}`} className="tx">
      <TxAvatar tx={tx} />
      <div style={{ minWidth: 0 }}>
        <div className="who ellipsis">{tx.counterpart_name}</div>
        <div className="when">{when} · {t(`tx.${tx.type}`)}</div>
      </div>
      <div className={`val ${tx.direction}`}>{signedMoney(tx.amount, tx.direction)}</div>
    </Link>
  );
}

/** Grey placeholder rows while loading */
export function TxSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <div className="tx" key={i} aria-hidden="true">
          <div className="av skel" />
          <div style={{ flex: 1 }}>
            <div className="skel" style={{ height: 12, width: "55%", borderRadius: 6 }} />
            <div className="skel" style={{ height: 10, width: "35%", borderRadius: 6, marginTop: 6 }} />
          </div>
          <div className="skel" style={{ height: 12, width: 60, borderRadius: 6 }} />
        </div>
      ))}
    </>
  );
}
