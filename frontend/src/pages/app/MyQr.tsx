/* Receive money with a QR code.
   My QR: always the same code (it can be printed or shared). The payer types the amount.
   QR with an amount: a new code for ONE payment, valid 15 minutes.
   Merchants can also show their shop QR.
   While this page is open we check for new payments every 4 seconds. */
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { notificationsApi, qrApi, walletApi } from "../../api/endpoints";
import type { QrOut } from "../../api/types";
import { useAuth } from "../../auth/AuthProvider";
import { Button } from "../../components/Button";
import { Notice, Sheet, useToast } from "../../components/Feedback";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { cleanAmount, money, prettyPhone } from "../../lib/format";
import { downloadBlob } from "../../lib/receipt";
import { AmountInput } from "./Send";

export default function MyQr() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const { user } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"personal" | "shop">("personal");
  const [amount, setAmount] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [askAmount, setAskAmount] = useState(false);
  const [qr, setQr] = useState<QrOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastBalance = useRef<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = mode === "shop" ? await qrApi.merchant() : await qrApi.my(amount);
      setQr(res);
    } catch (e) {
      setError(errText(e));
    }
  }, [mode, amount, errText]);

  useEffect(() => { load(); }, [load]);

  // a QR with an amount ends after 15 minutes: go back to My QR
  useEffect(() => {
    if (!qr?.amount) return;
    const id = window.setTimeout(() => setAmount(null), qr.expires_in * 1000);
    return () => window.clearTimeout(id);
  }, [qr]);

  // draw the QR image
  useEffect(() => {
    if (!qr || !canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, qr.payload, {
      width: 220, margin: 1, errorCorrectionLevel: "M", color: { dark: "#8E0B23", light: "#FFFFFF" },
    });
  }, [qr]);

  // money received while the QR is shown: tell the user and show a new code
  useEffect(() => {
    const id = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const w = await walletApi.get();
        if (lastBalance.current !== null && Number(w.balance) > Number(lastBalance.current)) {
          const diff = (Number(w.balance) - Number(lastBalance.current)).toFixed(2);
          toast(t("myqr.received", { amount: money(diff) }), "ok");
          navigator.vibrate?.([80, 60, 80]);
          notificationsApi.unreadCount().catch(() => {});
          if (mode === "personal" && amount) setAmount(null); // the one-time code was used
        }
        lastBalance.current = w.balance;
      } catch { /* ignore while offline */ }
    }, 4000);
    return () => window.clearInterval(id);
  }, [mode, amount, toast, t]);

  const download = async () => {
    // QR + name + brand band in one image
    const qrCanvas = canvasRef.current;
    if (!qrCanvas || !qr) return;
    const c = document.createElement("canvas");
    c.width = 600; c.height = 760;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 600, 760);
    grad.addColorStop(0, "#00A03A"); grad.addColorStop(1, "#004D1C");
    g.fillStyle = grad; g.fillRect(0, 0, 600, 760);
    g.fillStyle = "#fff"; g.fillRect(60, 120, 480, 480);
    g.drawImage(qrCanvas, 80, 140, 440, 440);
    g.textAlign = "center"; g.fillStyle = "#fff";
    g.font = "700 34px 'IBM Plex Sans Arabic', sans-serif";
    g.fillText(qr.owner_name, 300, 76);
    g.font = "700 22px 'IBM Plex Sans Arabic', sans-serif";
    g.fillText(qr.amount ? `${money(qr.amount)} SDG` : "SUDAPAY QR", 300, 660);
    g.font = "500 18px 'IBM Plex Sans Arabic', sans-serif";
    g.fillText("SudaPay", 300, 710);
    c.toBlob((b) => b && downloadBlob(b, `SudaPay-QR-${qr.owner_name.replace(/\s+/g, "-")}.png`), "image/png");
  };

  return (
    <Screen nav>
      <Hero back="/home" title={t("myqr.title")}>
        <div className="tabs">
          <button type="button" onClick={() => navigate("/send")}>{t("send.tabSend")}</button>
          <button type="button" className="on">{t("send.tabReceive")}</button>
        </div>
      </Hero>

      {user?.is_merchant && (
        <div className="pad-x">
          <div className="seg">
            <button type="button" className={mode === "personal" ? "on" : ""} onClick={() => setMode("personal")}>{t("myqr.personal")}</button>
            <button type="button" className={mode === "shop" ? "on" : ""} onClick={() => setMode("shop")}>{t("myqr.shop")}</button>
          </div>
        </div>
      )}

      <div className="qr-card">
        <div className="cap">{t("myqr.caption")}</div>
        <div className="nm">{qr?.owner_name ?? user?.full_name}</div>
        <div className="qr-frame">
          <div className="qr-inner">
            <canvas ref={canvasRef} width={220} height={220} aria-label="QR code" role="img" style={{ opacity: qr ? 1 : 0.15 }} />
          </div>
          <div className="qr-band">{qr?.amount ? t("myqr.forAmount", { amount: money(qr.amount) }) : "SUDAPAY QR"}</div>
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>
          {mode === "shop" ? t("myqr.shopHint") : amount ? t("myqr.oneTime") : t("myqr.staticHint")}
        </p>
        {error && <Notice kind="error">{error}</Notice>}

        <div className="row2">
          <Button variant="green" icon="download" onClick={download} disabled={!qr}>{t("myqr.download")}</Button>
        </div>
        {mode === "personal" && (
          amount ? (
            <Button variant="ghost" icon="x" onClick={() => setAmount(null)}>{t("myqr.clearAmount")}</Button>
          ) : (
            <Button variant="ghost" onClick={() => { setDraft(""); setAskAmount(true); }}>{t("myqr.setAmount")}</Button>
          )
        )}
        {user && <p className="small muted" style={{ marginTop: 12 }}>{t("myqr.orPhone", { phone: prettyPhone(user.phone_local) })}</p>}
      </div>

      <Sheet open={askAmount} onClose={() => setAskAmount(false)} label={t("myqr.setAmount")}>
        <h2>{t("myqr.setAmount")}</h2>
        <AmountInput label={t("myqr.amountLabel")} value={draft} onChange={(v) => setDraft(cleanAmount(v))} />
        <Button disabled={!(Number(draft) >= 1)} onClick={() => { setAmount(draft); setAskAmount(false); }}>{t("myqr.apply")}</Button>
      </Sheet>
    </Screen>
  );
}
