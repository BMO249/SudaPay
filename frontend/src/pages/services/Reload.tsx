/* Add money with a Cash Reload voucher (16-digit code from an agent). */
import { useState } from "react";
import { useNavigate } from "react-router";

import { reloadApi } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { FieldError } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { digitsOnly } from "../../lib/format";


/** "4821773019562048" -> "4821-7730-1956-2048" while typing */
const groups = (d: string) => d.replace(/(\d{4})(?=\d)/g, "$1-");

export default function Reload() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const redeem = async () => {
    setBusy(true);
    setError(null);
    try {
      const tx = await reloadApi.redeem(code);
      navigate(`/tx/${tx.transaction_id}`, { replace: true, state: { fresh: true, tx } });
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Hero back="/home" title={t("reload.title")} />
      <div className="pad-x grow">
        <div className="card">
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <div className="av g"><Icon name="cash" /></div>
            <div>
              <h2>{t("reload.cash")}</h2>
              <p className="sub" style={{ marginTop: 2 }}>{t("reload.cashSub")}</p>
            </div>
          </div>
          <ol className="how">
            <li>{t("reload.s1")}</li>
            <li>{t("reload.s2")}</li>
            <li>{t("reload.s3")}</li>
          </ol>
        </div>

        <div className="field">
          <label htmlFor="voucher">{t("reload.code")}</label>
          <input id="voucher" className="input voucher-input" inputMode="numeric" autoComplete="off" dir="ltr"
                 placeholder="0000-0000-0000-0000" value={groups(code)}
                 onChange={(e) => { setCode(digitsOnly(e.target.value, 16)); setError(null); }}
                 onKeyDown={(e) => e.key === "Enter" && code.length === 16 && redeem()} />
        </div>
        <FieldError error={error} />

        <div className="sec-title" style={{ margin: "22px 0 8px" }}><h2>{t("reload.other")}</h2></div>
        <div className="list">
          <div className="tx" style={{ opacity: .6 }}>
            <div className="av k"><Icon name="wallet" /></div>
            <div><div className="who">{t("reload.card")}</div><div className="when">{t("reload.soon")}</div></div>
            <span className="badge grey" style={{ marginInlineStart: "auto" }}>{t("reload.soon")}</span>
          </div>
          <div className="tx" style={{ opacity: .6 }}>
            <div className="av k"><Icon name="transfer" /></div>
            <div><div className="who">{t("reload.bank")}</div><div className="when">{t("reload.soon")}</div></div>
            <span className="badge grey" style={{ marginInlineStart: "auto" }}>{t("reload.soon")}</span>
          </div>
        </div>

        <div className="bottom-actions">
          <Button loading={busy} disabled={code.length !== 16} onClick={redeem} icon="plus">{t("reload.redeem")}</Button>
        </div>
      </div>
    </Screen>
  );
}
