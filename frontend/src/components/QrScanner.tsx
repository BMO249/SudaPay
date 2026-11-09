/* Camera QR scanner, used by "Scan to pay" (customers) and "Collect payment" (shops).
   Camera access needs HTTPS (or localhost). Without a camera the user can scan
   from a photo or type the code. jsQR (the decoder) loads only when needed. */
import { useEffect, useRef, useState } from "react";

import { useI18n } from "../i18n/I18nProvider";
import type { TKey } from "../i18n/en";
import { Button } from "./Button";
import { Notice } from "./Feedback";
import { Field, FieldError } from "./Field";
import { Icon } from "./Icon";

/** WhatsApp, Instagram, Facebook ... open links in their own small browser, which often blocks the camera. */
function inAppBrowser(): boolean {
  const ua = navigator.userAgent;
  return ["WhatsApp", "FBAN", "FBAV", "Instagram", "Snapchat", "MicroMessenger", "Line/", "; wv)"].some((k) => ua.includes(k));
}

type Decoder = (data: Uint8ClampedArray, w: number, h: number) => { data: string } | null;
const loadDecoder = () => import("jsqr").then((m) => m.default as unknown as Decoder);

type Props = {
  /** called with the text of a found QR; while it runs, scanning pauses */
  onCode: (text: string) => Promise<void> | void;
  error?: string | null;
  label: string;
};

export function QrScanner({ onCode, error, label }: Props) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [camState, setCamState] = useState<"starting" | "on" | "ask" | TKey>("starting");
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [attempt, setAttempt] = useState(0); // 0 = not started yet; +1 starts the camera (again)
  const inApp = inAppBrowser();

  // Before asking: if the camera was allowed already, start at once. Otherwise show a clear
  // "Allow camera" button, so the phone's permission window opens after a tap (works best on all phones).
  useEffect(() => {
    if (inApp) { setCamState("scan.inApp"); return; }
    const perms = navigator.permissions as Permissions | undefined;
    if (!perms?.query) { setCamState("ask"); return; }
    perms.query({ name: "camera" as PermissionName })
      .then((st) => (st.state === "granted" ? setAttempt(1) : setCamState(st.state === "denied" ? "scan.denied" : "ask")))
      .catch(() => setCamState("ask"));
  }, [inApp]);

  // start the camera and read frames until a QR is found
  useEffect(() => {
    if (attempt === 0) return;
    let stop = false;
    let busy = false;
    let stream: MediaStream | null = null;
    (async () => {
      if (!window.isSecureContext) return setCamState("scan.insecure");
      if (!navigator.mediaDevices?.getUserMedia) return setCamState("scan.noCamera");
      try {
        // back camera, sharp enough to read small codes
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
        });
        if (stop) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        const video = videoRef.current!;
        video.setAttribute("playsinline", ""); // iPhone: play inside the page, not full screen
        video.srcObject = stream;
        await video.play();
        setCamState("on");
        const decode = await loadDecoder();
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const tick = async () => {
          if (stop) return;
          if (!busy && video.readyState >= 2 && video.videoWidth) {
            // read only the square in the middle (where the frame is): faster and more exact
            const vw = video.videoWidth, vh = video.videoHeight, side = Math.min(vw, vh), size = 560;
            if (canvas.width !== size) { canvas.width = size; canvas.height = size; }
            ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, size, size);
            const code = decode(ctx.getImageData(0, 0, size, size).data, size, size);
            if (code?.data) {
              busy = true;
              navigator.vibrate?.(60);
              try { await onCodeRef.current(code.data.trim()); } finally { busy = false; }
            }
          }
          setTimeout(tick, 180);
        };
        tick();
      } catch (e) {
        const name = (e as DOMException)?.name;
        setCamState(name === "NotAllowedError" ? "scan.denied" : "scan.noCamera");
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((tr) => tr.stop()); };
  }, [attempt]);

  const fromPhoto = async (file?: File) => {
    if (!file) return;
    setPhotoError(null);
    const decode = await loadDecoder();
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const code = decode(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    if (code?.data) onCode(code.data.trim());
    else setPhotoError(t("scan.noQrInPhoto"));
  };

  return (
    <>
      <div className="scan-view">
        {/* always in the page (iPhone draws a video wrongly when it starts hidden) */}
        <video ref={videoRef} playsInline muted autoPlay aria-label={label} className={camState === "on" ? "on" : ""} />
        {camState === "starting" && attempt > 0 && <div className="scan-msg"><div className="spin sm" /> {t("scan.starting")}</div>}
        {camState === "ask" && (
          <div className="scan-ask">
            <Icon name="camera" size={38} />
            <p>{t("scan.askText")}</p>
            <Button variant="green" icon="camera" onClick={() => { setCamState("starting"); setAttempt((n) => n + 1); }}>{t("scan.allow")}</Button>
          </div>
        )}
        {camState !== "on" && camState !== "starting" && camState !== "ask" && <div className="scan-msg"><Icon name="camera" size={34} /></div>}
        <span className="scan-frame" aria-hidden="true" />
        {camState === "on" && <span className="scan-line" aria-hidden="true" />}
        <canvas ref={canvasRef} hidden />
      </div>
      {camState !== "on" && camState !== "starting" && camState !== "ask" && (
        <>
          <Notice>{t(camState)}</Notice>
          {camState === "scan.inApp" && (
            <Button variant="ghost" icon="copy" onClick={() => { navigator.clipboard?.writeText(window.location.href).catch(() => {}); }}>{t("scan.copyLink")}</Button>
          )}
          {camState === "scan.denied" && (
            <div className="card cam-help">
              <b>{t("scan.howTitle")}</b>
              <p><b>Android (Chrome):</b> {t("scan.howAndroid")}</p>
              <p><b>iPhone (Safari):</b> {t("scan.howIphone")}</p>
            </div>
          )}
          <Button variant="green" icon="camera" onClick={() => { setCamState("starting"); setAttempt((n) => n + 1); }}>{t("scan.retry")}</Button>
        </>
      )}
      <FieldError error={error ?? photoError} />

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
          <Button disabled={!manual.trim()} onClick={() => onCode(manual.trim())}>{t("scan.check")}</Button>
        </>
      )}
    </>
  );
}
