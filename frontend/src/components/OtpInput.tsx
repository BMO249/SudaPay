/* 6 boxes for a one-time code. Supports typing, paste and backspace.
   Always left-to-right, even in Arabic (numbers read left to right). */
import { useRef } from "react";

import { digitsOnly } from "../lib/format";

type Props = { value: string; onChange: (v: string) => void; length?: number; error?: boolean; autoFocus?: boolean };

export function OtpInput({ value, onChange, length = 6, error = false, autoFocus = true }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const setAt = (i: number, digit: string) => {
    const chars = value.padEnd(length, " ").split("");
    chars[i] = digit || " ";
    onChange(chars.join("").replace(/\s+$/, "").replace(/ /g, ""));
  };

  return (
    <div className={`otp-row ${error ? "error" : ""}`} role="group" aria-label="One-time code">
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          aria-label={`Digit ${i + 1}`}
          autoFocus={autoFocus && i === 0}
          value={value[i] ?? ""}
          onChange={(e) => {
            const d = digitsOnly(e.target.value, length);
            if (d.length > 1) { // paste or autofill of the whole code
              onChange(d.slice(0, length));
              focus(d.length);
              return;
            }
            setAt(i, d);
            if (d) focus(i + 1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !value[i]) focus(i - 1);
            if (e.key === "ArrowLeft") focus(i - 1);
            if (e.key === "ArrowRight") focus(i + 1);
          }}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
}
