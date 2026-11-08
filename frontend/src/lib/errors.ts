/* Turn an API error into a sentence in the user's language. */
import { useCallback } from "react";

import { ApiError } from "../api/client";
import type { TKey } from "../i18n/en";
import { useI18n } from "../i18n/I18nProvider";
import { money } from "./format";

type T = (key: TKey, vars?: Record<string, string | number | undefined>) => string;
type Has = (key: string) => key is TKey;

export function errorText(err: unknown, t: T, has: Has, lang: "ar" | "en" = "en"): string {
  if (!(err instanceof ApiError)) return t("errors.generic");
  const key = `errors.${err.code}`;
  if (!has(key)) return err.message || t("errors.generic");

  const x = err.extra;
  const seconds = Number(x.retry_after ?? 0);
  const text = t(key, {
    attempts_left: x.attempts_left as number | undefined,
    retry_after: seconds,
    minutes: Math.max(1, Math.ceil(seconds / 60)),
    min: x.min ? money(x.min as string) : undefined,
    max: x.max ? money(x.max as string) : undefined,
    remaining: x.remaining ? money(x.remaining as string) : undefined,
    label: String((lang === "ar" ? x.label_ar : x.label_en) ?? ""),
  });
  // e.g. wrong password: also tell how many tries are left before the lock
  if (typeof x.attempts_left === "number" && !text.includes(String(x.attempts_left))) {
    return text + " " + t("errors.attemptsLeft", { n: x.attempts_left });
  }
  return text;
}

/** Hook version: const errText = useErrorText(); errText(err) */
export function useErrorText() {
  const { t, has, lang } = useI18n();
  // stable between renders, so it is safe inside useEffect / useCallback deps
  return useCallback((err: unknown) => errorText(err, t, has, lang), [t, has, lang]);
}

/** Field errors from a 422 response: { phone: "...", email: "..." } */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || err.code !== "VALIDATION_ERROR") return {};
  return Object.fromEntries(err.fields.map((f) => [f.field, f.message]));
}
