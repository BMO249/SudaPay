/* Checks in the browser, same rules as the server (app/schemas/auth.py).
   They give quick feedback. The server still checks everything again. */
import type { TKey } from "../i18n/en";

export function checkFullName(v: string): TKey | null {
  const name = v.trim().replace(/\s+/g, " ");
  if (!name) return "val.required";
  if (name.split(" ").length < 2 || name.length < 3) return "val.fullName";
  if (!/^[\p{L}\s'.-]+$/u.test(name)) return "val.nameLetters";
  return null;
}

export function checkEmail(v: string): TKey | null {
  if (!v.trim()) return "val.required";
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? null : "val.email";
}

export function ageOn(dob: string, today = new Date()): number {
  const d = new Date(dob + "T00:00:00");
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
  return age;
}

export function checkDob(v: string): TKey | null {
  if (!v) return "val.required";
  if (Number.isNaN(new Date(v).getTime())) return "val.dob";
  const age = ageOn(v);
  if (age < 18) return "val.age";
  if (age > 120) return "val.dob";
  return null;
}

export function checkPassword(v: string): TKey | null {
  if (!v) return "val.required";
  if (v.length < 8) return "val.passwordShort";
  if (new TextEncoder().encode(v).length > 72) return "val.passwordLong"; // bcrypt limit
  if (!/[A-Za-z؀-ۿ]/.test(v) || !/\d/.test(v)) return "val.passwordMix";
  return null;
}

/** 111111, 123456, 987654 ... are not allowed */
export function isWeakPin(pin: string): boolean {
  return new Set(pin).size === 1 || "0123456789".includes(pin) || "9876543210".includes(pin);
}

/** Latest birthday allowed for an 18 year old, for <input type="date" max> */
export function maxDob(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return d.toISOString().slice(0, 10);
}
