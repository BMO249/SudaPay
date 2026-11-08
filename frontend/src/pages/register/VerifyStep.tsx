/* SIMULATED identity check: shows progress for a few seconds, then "verified".
   A real launch would send the photos to an accredited e-KYC provider here. */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";

export function Verifying() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const steps = [t("reg.verifying.s1"), t("reg.verifying.s2"), t("reg.verifying.s3")];

  useEffect(() => {
    const timers = [
      setTimeout(() => setStep(1), 900),
      setTimeout(() => setStep(2), 1800),
      setTimeout(() => setStep(3), 2700),
      setTimeout(() => navigate("/register/verified", { replace: true }), 3200),
    ];
    return () => timers.forEach(clearTimeout);
  }, [navigate]);

  return (
    <Screen className="center pad-x">
      <div className="spin" />
      <h1>{t("reg.verifying.title")}</h1>
      <p className="sub">{t("reg.verifying.sub")}</p>
      <ul className="verify-list" aria-live="polite">
        {steps.map((s, i) => (
          <li key={s} className={i < step ? "done" : i === step ? "now" : ""}>
            <span>{i < step ? <Icon name="check" size={14} /> : null}</span>{s}
          </li>
        ))}
      </ul>
    </Screen>
  );
}

export function Verified() {
  const navigate = useNavigate();
  const { t } = useI18n();
  return (
    <Screen className="center pad-x">
      <div className="icon-circle ok"><Icon name="check" /></div>
      <span className="badge" style={{ marginBottom: 10 }}><Icon name="shield" /> {t("common.simulation")}</span>
      <h1>{t("reg.verified.title")}</h1>
      <p className="sub">{t("reg.verified.sub")}</p>
      <div style={{ width: "100%", marginTop: 24 }}>
        <Button variant="green" icon="lock" onClick={() => navigate("/register/pin")}>{t("reg.verified.setPin")}</Button>
      </div>
    </Screen>
  );
}
