/* Pay at shop (like a payment code at the counter):
   1 the customer enters the PIN
   2 a one-time QR appears for 2 minutes
   3 the shop scans it and enters the amount; the money leaves the wallet at once.
   While the code is shown we check every 3 seconds whether the shop has charged it. */
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { qrApi, txApi as transactionsApi } from "../../api/endpoints";
import { Button } from "../../components/Button";
import { Notice } from "../../components/Feedback";
import { Icon } from "../../components/Icon";
import { PinConfirm } from "../../components/PinConfirm";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { mmss, useCountdown } from "../../lib/useCountdown";

export default function PayAtShop() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [code, setCode] = useState<string | null>(null);
  const lastTx = useRef<string | null | undefined>(undefined);
  const [left, restart] = useCountdown(0);
  const until = useRef(0);

  const showCode = async (pin: string) => {
    // remember the newest payment now, so a new one (the shop's charge) can be noticed
    const page = await transactionsApi.list({ limit: 1 });
    lastTx.current = page.items[0]?.transaction_id ?? null;
    const r = await qrApi.payCode(pin);
    until.current = Date.now() + r.expires_in * 1000;
    restart(r.expires_in);
    setCode(r.payload);
  };

  // draw the code
  useEffect(() => {
    if (!code || !canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, code, {
      width: 230, margin: 1, errorCorrectionLevel: "M", color: { dark: "#141414", light: "#FFFFFF" },
    });
  }, [code]);

  // the shop charged the code: open the receipt
  useEffect(() => {
    if (!code) return;
    const id = window.setInterval(async () => {
      if (Date.now() >= until.current + 5000) return; // code ended: stop asking
      try {
        const page = await transactionsApi.list({ limit: 1 });
        const tx = page.items[0];
        if (tx && tx.transaction_id !== lastTx.current && tx.type === "qr_payment" && tx.direction === "out") {
          navigator.vibrate?.([80, 60, 80]);
          navigate(`/tx/${tx.transaction_id}`, { replace: true, state: { fresh: true } });
        }
      } catch { /* offline for a moment */ }
    }, 3000);
    return () => window.clearInterval(id);
  }, [code, navigate]);

  if (!code) {
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => navigate("/home")}>
          <Icon name="arrl" className="flip-rtl" /> {t("common.back")}
        </button>
        <PinConfirm title={t("payshop.title")} sub={t("payshop.pinSub")} onSubmit={showCode} />
      </Screen>
    );
  }

  const expired = left === 0 && Date.now() >= until.current;
  return (
    <Screen>
      <Hero back="/home" title={t("payshop.title")} sub={t("payshop.sub")} />
      <div className="qr-card">
        <div className="qr-frame" style={{ opacity: expired ? 0.25 : 1 }}>
          <div className="qr-inner">
            <canvas ref={canvasRef} width={230} height={230} role="img" aria-label={t("payshop.title")} />
          </div>
          <div className="qr-band">{t("payshop.band")}</div>
        </div>
        {expired ? (
          <>
            <p className="small muted" style={{ marginTop: 12 }}>{t("payshop.expired")}</p>
            <Button onClick={() => setCode(null)}>{t("payshop.new")}</Button>
          </>
        ) : (
          <div className="timer" aria-live="off">
            {t("payshop.validFor", { time: mmss(left) })}
            <div className="timer-bar"><i style={{ width: `${(left / 120) * 100}%` }} /></div>
          </div>
        )}
        <Notice>{t("payshop.safety")}</Notice>
      </div>
    </Screen>
  );
}
