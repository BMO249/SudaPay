/* Buy airtime for a Sudan number (Zain, MTN, Sudani) or a Malaysia number (Maxis, CelcomDigi, U Mobile). */
import { useRef, useState } from "react";
import { useNavigate } from "react-router";

import { newClientRef } from "../../api/client";
import { billsApi, walletApi } from "../../api/endpoints";
import { useAuth } from "../../auth/AuthProvider";
import { Button } from "../../components/Button";
import { FieldError, PhoneField } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { PinConfirm } from "../../components/PinConfirm";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { cleanAmount, isMobile, money, prettyPhone } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";

const AMOUNTS = ["100", "200", "500", "1000", "2000"];
const OPERATOR_COLORS: Record<string, string> = {
  ZAIN: "#6E2C91", MTN: "#E5B300", SUDANI: "#0B7A3E", MAXIS: "#00A651", CELCOMDIGI: "#0057B8", UMOBILE: "#F37021",
};
const MALAYSIA_OPERATORS = ["MAXIS", "CELCOMDIGI", "UMOBILE"];

export default function Airtime() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [operator, setOperator] = useState<string | null>(null);
  const [phone, setPhone] = useState(user?.phone_local ?? "");
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState<"form" | "pin">("form");
  const clientRef = useRef(newClientRef());
  const { data: operators } = useLoad(() => billsApi.billers("telecom"), []);
  const { data: wallet } = useLoad(() => walletApi.get(), []);
  // show only the operators of the number's country
  const inMalaysia = phone.startsWith("+60");
  const shownOps = (operators ?? []).filter((o) => MALAYSIA_OPERATORS.includes(o.code) === inMalaysia);
  const op = shownOps.find((o) => o.code === operator);
  const opName = op ? (lang === "ar" ? op.name_ar : op.name_en) : "";

  const pay = async (pin: string) => {
    const tx = await billsApi.airtime({ operator_code: operator!, phone, amount, pin }, clientRef.current);
    navigate(`/tx/${tx.transaction_id}`, { replace: true, state: { fresh: true, tx } });
  };

  if (step === "pin" && op) {
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => setStep("form")}><Icon name="arrl" className="flip-rtl" /> {t("common.back")}</button>
        <PinConfirm sub={t("air.paying", { amount: money(amount), operator: opName, phone: prettyPhone(phone) })} onSubmit={pay} />
      </Screen>
    );
  }

  const tooMuch = wallet ? Number(amount) > Number(wallet.balance) : false;
  const ready = !!op && isMobile(phone) && Number(amount) >= 1 && !tooMuch;
  return (
    <Screen>
      <Hero back="/home" title={t("air.title")} />
      <div className="pad-x grow">
        <PhoneField label={t("air.phone")} value={phone} onChange={setPhone}
                    error={phone.length >= 9 && !isMobile(phone) ? t("val.phone") : null} />
        {user && phone !== user.phone_local && (
          <button type="button" className="chip" style={{ marginTop: 8, fontFamily: "var(--font)" }} onClick={() => setPhone(user.phone_local)}>{t("air.myNumber")}</button>
        )}
        <div className="field"><span className="label">{t("air.operator")}</span></div>
        <div className="operators">
          {shownOps.map((o) => (
            <button type="button" key={o.code} className={`operator ${operator === o.code ? "sel" : ""}`}
                    onClick={() => setOperator(o.code)} aria-pressed={operator === o.code}>
              <span className="op-dot" style={{ background: OPERATOR_COLORS[o.code] ?? "var(--red)" }}>{o.name_en[0]}</span>
              {lang === "ar" ? o.name_ar : o.name_en}
            </button>
          ))}
        </div>
        <div className="field"><span className="label">{t("tx.amount")}</span></div>
        <div className="chips" style={{ justifyContent: "flex-start" }}>
          {AMOUNTS.map((a) => (
            <button type="button" key={a} className={`chip ${amount === a ? "on" : ""}`} onClick={() => setAmount(a)}>{money(a).replace(".00", "")}</button>
          ))}
        </div>
        <input className="input mono" inputMode="decimal" placeholder={t("air.custom")} aria-label={t("air.custom")}
               style={{ marginTop: 10 }} value={AMOUNTS.includes(amount) ? "" : amount}
               onChange={(e) => setAmount(cleanAmount(e.target.value))} />
        {wallet && <p className="small muted" style={{ marginTop: 10 }}>{t("send.available", { amount: money(wallet.balance) })}</p>}
        <FieldError error={tooMuch ? t("send.notEnough") : null} />
        <div className="bottom-actions">
          <Button disabled={!ready} onClick={() => setStep("pin")}>{t("air.buy")}</Button>
        </div>
      </div>
    </Screen>
  );
}
