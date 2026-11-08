/* Draw a receipt as a PNG image (canvas), then download or share it.
   Works offline and needs no PDF library. */
import type { TransactionDetail } from "../api/types";
import { fullDate, money } from "./format";

type Row = [string, string];

export async function receiptPng(
  tx: TransactionDetail,
  rows: Row[],
  labels: { title: string; amountLabel: string; status: string; footer: string },
  rtl: boolean,
): Promise<Blob> {
  await document.fonts?.ready; // use IBM Plex once it is loaded
  const W = 720, pad = 48, rowH = 58;
  const H = 360 + rows.length * rowH + 120;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const font = (w: number, s: number) => `${w} ${s}px 'IBM Plex Sans Arabic', 'Segoe UI', sans-serif`;

  // background
  g.fillStyle = "#F3F4F8";
  g.fillRect(0, 0, W, H);

  // header gradient + flag ribbon
  const grad = g.createLinearGradient(0, 0, W, 220);
  grad.addColorStop(0, "#E01238");
  grad.addColorStop(0.55, "#8A0F2B");
  grad.addColorStop(1, "#3A1216");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, 230);
  const ribbon: [string, number][] = [["#00A03A", 0.14], ["#D21034", 0.32], ["#FFFFFF", 0.12], ["#141414", 0.42]];
  let x = 0;
  for (const [color, part] of ribbon) { g.fillStyle = color; g.fillRect(x, 0, W * part, 8); x += W * part; }

  g.textAlign = "center";
  g.fillStyle = "#FFFFFF";
  g.font = font(700, 30);
  g.fillText("SudaPay", W / 2, 70);
  g.font = font(500, 22);
  g.fillStyle = "#FFD9E0";
  g.fillText(labels.title, W / 2, 106);
  g.font = `600 52px 'IBM Plex Mono', monospace`;
  g.fillStyle = "#FFFFFF";
  g.fillText(`${tx.direction === "in" ? "+" : "-"}${money(tx.amount)} SDG`, W / 2, 180);

  // card
  const top = 260;
  g.fillStyle = "#FFFFFF";
  roundRect(g, pad / 2, top - 20, W - pad, rows.length * rowH + 40, 22);
  g.fill();
  g.fillStyle = "#D21034";
  g.fillRect(pad / 2, top - 20, 6, rows.length * rowH + 40);

  rows.forEach(([label, value], i) => {
    const y = top + i * rowH + 30;
    g.font = font(400, 22);
    g.fillStyle = "#8A8F98";
    g.textAlign = rtl ? "right" : "left";
    g.fillText(label, rtl ? W - pad : pad, y);
    g.font = font(600, 22);
    g.fillStyle = "#1C1C1E";
    g.textAlign = rtl ? "left" : "right";
    g.fillText(fit(g, value, W / 2 - 20), rtl ? pad : W - pad, y);
    if (i < rows.length - 1) {
      g.strokeStyle = "#E8EAF0";
      g.setLineDash([6, 6]);
      g.beginPath();
      g.moveTo(pad, y + 22);
      g.lineTo(W - pad, y + 22);
      g.stroke();
      g.setLineDash([]);
    }
  });

  g.textAlign = "center";
  g.font = font(500, 18);
  g.fillStyle = "#8A8F98";
  g.fillText(labels.footer, W / 2, H - 50);
  g.fillText(fullDate(new Date().toISOString(), rtl ? "ar" : "en"), W / 2, H - 24);

  return new Promise((resolve) => c.toBlob((b) => resolve(b!), "image/png"));
}

function fit(g: CanvasRenderingContext2D, text: string, max: number): string {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 3 && g.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Share with the phone's share sheet if possible, else download. */
export async function shareOrDownload(blob: Blob, filename: string, text: string): Promise<"shared" | "downloaded"> {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return "shared";
    } catch {
      /* user closed the share sheet */
    }
  }
  downloadBlob(blob, filename);
  return "downloaded";
}
