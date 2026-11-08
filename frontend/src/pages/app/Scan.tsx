/* Scan a QR with the camera and pay.
   Camera access needs HTTPS (or localhost). If there is no camera, the user
   can scan from a photo or type the code (useful on a computer for the demo).
   jsQR (the decoder) is loaded only when this page opens. */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { newClientRef } from "../../api/client";
import { qrApi, walletApi } from "../../api/endpoints";
import type { QrResolveOut } from "../../api/types";
import { Button } from "../../components/Button";
import { Notice } from "../../components/Feedback";
import { Field, FieldError } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { PinConfirm } from "../../components/PinConfirm";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import type { TKey } from "../../i18n/en";
import { useErrorText } from "../../lib/errors";
import { money } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { AmountInput } from "./Send";

type Decoder = (data: Uint8ClampedArray, w: number, h: number) => { data: string } | null;
const loadDecoder = () => import("jsqr").then((m) => m.default as unknown as Decoder);

export default function Scan() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camState, setCamState] = useState<"starting" | "on" | TKey>("starting");
  const [payload, setPayload] = useState<string | null>(null);
  const [info, setInfo] = useState<QrResolveOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState<"scan" | "confirm" | "pin">("scan");
  const clientRef = useRef(newClientRef());
  const { data: wallet } = useLoad(() => walletApi.get(), []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
  }, []);

  const check = useCallback(async (text: string) => {
    setError(null);
    try {
      const res = await qrApi.resolve(text.trim());
      stopCamera();
      setPayload(text.trim());
      setInfo(res);
      setAmount(res.amount ?? "");
      setStep("confirm");
    } catch (e) {
      setError(errText(e));
    }
  }, [errText, stopCamera]);

  // start the camera and read frames until a QR is found
  useEffect(() => {
    if (step !== "scan") return;
    let stop = false;
    let found = false;
    (async () => {
      if (!window.isSecureContext) return setCamState("scan.insecure");
      if (!navigator.mediaDevices?.getUserMedia) return setCamState("scan.noCamera");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stop) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        setCamState("on");
        const decode = await loadDecoder();
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const tick = async () => {
          if (stop || found) return;
          if (video.readyState >= 2 && video.videoWidth) {
            const w = 480, h = Math.round((video.videoHeight / video.videoWidth) * 480);
            canvas.width = w; canvas.height = h;
            ctx.drawImage(video, 0, 0, w, h);
            const code = decode(ctx.getImageData(0, 0, w, h).data, w, h);
            if (code?.data) {
              found = true;
              navigator.vibrate?.(60);
              await check(code.data);
              found = false; // keep scanning if the code was not valid
            }
          }
          setTimeout(tick, 250);
        };
        tick();
      } catch (e) {
        const name = (e as DOMException)?.name;
        setCamState(name === "NotAllowedError" ? "scan.denied" : "scan.noCamera");
      }
    })();
    return () => { stop = true; stopCamera(); };
  }, [step, check, stopCamera]);

  const fromPhoto = async (file?: File) => {
    if (!file) return;
    setError(null);
    const decode = await loadDecoder();
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const code = decode(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    if (code?.data) check(code.data);
    else setError(t("scan.noQrInPhoto"));
  };

  const pay = async (pin: string) => {
    const tx = await qrApi.pay({ payload: payload!, amount: info?.amount ? null : amount, pin }, clientRef.current);
    navigate(`/tx/${tx.transaction_id}`, { replace: true, state: { fresh: true, tx } });
  };

  // ---------- PIN ----------
  if (step === "pin" && info) {
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => setStep("confirm")}>
          <Icon name="arrl" className="flip-rtl" /> {t("common.back")}
        </button>
        <PinConfirm sub={t("scan.payingSub", { amount: money(amount), name: info.name })} onSubmit={pay} />
      </Screen>
    );
  }

  // ---------- confirm ----------
  if (step === "confirm" && info) {
    const n = Number(amount);
    const tooMuch = wallet ? n > Number(wallet.balance) : false;
    return (
      <Screen className="pad-x flow">
        <button type="button" className="back dark" onClick={() => { setStep("scan"); setInfo(null); }}>
          <Icon name="arrl" className="flip-rtl" /> {t("scan.again")}
        </button>
        <span className="badge" style={{ alignSelf: "flex-start" }}><Icon name="check" /> {t("scan.valid")}</span>
        <h1 className="h-acc">{t("scan.confirm")}</h1>
        <div className="receipt">
          <div className="r"><span>{t("scan.payTo")}</span><b>{info.is_merchant && <Icon name="store" size={15} className="inline" />} {info.name}</b></div>
          {info.amount && <div className="r"><span>{t("tx.amount")}</span><b><span className="mono">{money(info.amount)}</span> {t("common.sdg")}</b></div>}
        </div>
        {info.amount ? (
          <Notice>{t("scan.fixedAmount")}</Notice>
        ) : (
          <AmountInput label={t("send.amount")} value={amount} onChange={setAmount} />
        )}
        {wallet && <p className="small muted" style={{ textAlign: "center", marginTop: 8 }}>{t("send.available", { amount: money(wallet.balance) })}</p>}
        <FieldError error={tooMuch ? t("send.notEnough") : null} />
        <div className="bottom-actions">
          <Button disabled={!(n >= 1) || tooMuch} onClick={() => setStep("pin")}>{t("send.review")}</Button>
        </div>
      </Screen>
    );
  }

  // ---------- scan ----------
  return (
    <Screen nav>
      <Hero back="/home" title={t("scan.title")} sub={t("scan.sub")} />
      <div className="pad-x grow">
        <div className="scan-view">
          <video ref={videoRef} playsInline muted aria-label={t("scan.title")} style={{ display: camState === "on" ? "block" : "none" }} />
          {camState === "starting" && <div className="scan-msg"><div className="spin sm" /> {t("scan.starting")}</div>}
          {camState !== "on" && camState !== "starting" && <div className="scan-msg"><Icon name="camera" size={34} /></div>}
          <span className="scan-frame" aria-hidden="true" />
          {camState === "on" && <span className="scan-line" aria-hidden="true" />}
          <canvas ref={canvasRef} hidden />
        </div>
        {camState !== "on" && camState !== "starting" && <Notice>{t(camState)}</Notice>}
        <FieldError error={error} />

        <div className="row2" style={{ marginTop: 6 }}>
          <label className="btn ghost" style={{ marginTop: 12 }}>
            <Icon name="download" /> <span>{t("scan.upload")}</span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => fromPhoto(e.target.files?.[0])} />
          </label>
          <Button variant="ghost" icon="key" onClick={() => setShowManual((s) => !s)}>{t("scan.manual")}</Button>
        </div>
        {showManual && (
          <>
            <Field label={t("scan.manual")} dir="ltr" value={manual} onChange={(e) => setManual(e.target.value)} placeholder={t("scan.manualPh")} />
            <Button disabled={!manual.trim()} onClick={() => check(manual)}>{t("scan.check")}</Button>
          </>
        )}
      </div>
    </Screen>
  );
}
