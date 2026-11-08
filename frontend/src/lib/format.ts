/* Formatting money, dates and phone numbers.
   Numbers always use Western digits (0-9) in both languages, as banks in
   Sudan do on receipts. Money comes from the API as a string like "1500.00". */
import type { Lang } from "../i18n/I18nProvider";

const moneyFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "12500" -> "12,500.00" */
export function money(value: string | number | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : value ?? 0;
  return moneyFmt.format(Number.isFinite(n) ? n : 0);
}

/** "+1,500.00" or "-1,500.00" for history rows */
export function signedMoney(value: string, direction: "in" | "out"): string {
  return (direction === "in" ? "+" : "-") + money(value);
}

const locale = (lang: Lang) => (lang === "ar" ? "ar-SD-u-nu-latn" : "en-GB");

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function time(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/** "Today, 10:24" / "Yesterday, 18:02" / "10 Jul, 15:40" */
export function shortDate(iso: string, lang: Lang, words: { today: string; yesterday: string }): string {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  let day: string;
  if (sameDay(d, now)) day = words.today;
  else if (sameDay(d, yesterday)) day = words.yesterday;
  else day = new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short" }).format(d);
  const comma = lang === "ar" ? "،" : ",";
  return `${day}${comma} ${time(iso, lang)}`;
}

/** "13 Jul 2026, 10:24" for receipts */
export function fullDate(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  }).format(new Date(iso));
}

/** Initials for avatars: "Fatima Osman" -> "FO", "أحمد حسن" -> "أح" */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Keep only digits, max length */
export function digitsOnly(value: string, max: number): string {
  // also accept Arabic-Indic digits typed on Arabic keyboards
  const western = value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  return western.replace(/\D/g, "").slice(0, max);
}

/** Amount typing: digits and one dot, 2 decimals max */
export function cleanAmount(value: string): string {
  const western = value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/g, ".");
  const [whole, ...rest] = western.replace(/[^\d.]/g, "").split(".");
  const dec = rest.join("").slice(0, 2);
  const w = whole.replace(/^0+(?=\d)/, "").slice(0, 9);
  return rest.length ? `${w || "0"}.${dec}` : w;
}

/** 0912345678 -> "091 234 5678" (easier to read) */
export function prettyPhone(local: string): string {
  const d = local.replace(/\D/g, "");
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : local;
}

/** Same rules as the server: 0912345678 / 912345678 / +249912345678 -> valid? */
export function isSudanMobile(raw: string): boolean {
  let d = raw.replace(/[\s\-()]/g, "");
  if (d.startsWith("+249")) d = "0" + d.slice(4);
  else if (d.startsWith("00249")) d = "0" + d.slice(5);
  else if (d.startsWith("249")) d = "0" + d.slice(3);
  else if (d.length === 9) d = "0" + d;
  return /^0[19]\d{8}$/.test(d);
}
