/* 6-digit PIN: dots + number pad. Also works with the keyboard.
   A finger or mouse presses on pointer DOWN (instant). onClick with detail 0 is a
   keyboard Enter/Space on a focused key, so each press counts exactly once.
   Calls onComplete when 6 digits are entered. */
import { useEffect, useRef } from "react";

import { useI18n } from "../i18n/I18nProvider";
import { Icon } from "./Icon";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (pin: string) => void;
  error?: boolean;   // shake the dots
  disabled?: boolean;
  length?: number;
};

export function PinPad({ value, onChange, onComplete, error = false, disabled = false, length = 6 }: Props) {
  const { lang } = useI18n();

  // the newest value, also between two fast taps (before React draws again)
  const current = useRef(value);
  current.current = value;

  const press = (d: string) => {
    if (disabled || current.current.length >= length) return;
    const next = current.current + d;
    current.current = next;
    onChange(next);
    if (next.length === length) onComplete?.(next);
    navigator.vibrate?.(8); // small touch feedback on Android
  };
  const del = () => {
    if (disabled) return;
    current.current = current.current.slice(0, -1);
    onChange(current.current);
  };

  // keyboard support (computer users)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") del();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <div className={`pin-dots ${error ? "error" : ""}`} aria-live="polite"
           aria-label={lang === "ar" ? `تم إدخال ${value.length} من ${length}` : `${value.length} of ${length} digits entered`}>
        {Array.from({ length }, (_, i) => <i key={i} className={i < value.length ? "full" : ""} />)}
      </div>
      <div className="pad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button type="button" key={d} onPointerDown={(e) => { e.preventDefault(); press(d); }}
                  onClick={(e) => e.detail === 0 && press(d)} disabled={disabled}>{d}</button>
        ))}
        <button type="button" className="blank" tabIndex={-1} aria-hidden="true" />
        <button type="button" onPointerDown={(e) => { e.preventDefault(); press("0"); }}
                onClick={(e) => e.detail === 0 && press("0")} disabled={disabled}>0</button>
        <button type="button" onPointerDown={(e) => { e.preventDefault(); del(); }}
                onClick={(e) => e.detail === 0 && del()} disabled={disabled} aria-label={lang === "ar" ? "حذف" : "Delete"}>
          <Icon name="arrl" />
        </button>
      </div>
    </>
  );
}
