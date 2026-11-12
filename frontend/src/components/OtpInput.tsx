/* 6 boxes for a one-time code.
   - Paste into ANY box (or the "Paste code" button): all digits fill in order at once.
     Other text is removed: "Your code: 482 913" -> 482913. Arabic digits work too.
   - The phone keyboard can suggest the code from the SMS (autocomplete="one-time-code").
   - Typing moves forward, Backspace moves back, arrow keys move between boxes.
   - The parent submits when the 6th digit is in (onChange gets the full code).
   Always left-to-right, even in Arabic (numbers read left to right). */
import { useEffect, useRef } from "react";
import type { ClipboardEvent, KeyboardEvent } from "react";

import { useI18n } from "../i18n/I18nProvider";
import { digitsOnly } from "../lib/format";

type Props = { value: string; onChange: (v: string) => void; length?: number; error?: boolean; autoFocus?: boolean };

export function OtpInput({ value, onChange: setValue, length = 6, error = false, autoFocus = true }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const { t } = useI18n();
  // the newest code, also before React draws again (focus moves right after a change)
  const latest = useRef(value);
  useEffect(() => { latest.current = value; }, [value]);
  const onChange = (v: string) => { latest.current = v; setValue(v); };

  const focus = (i: number) => {
    const box = refs.current[Math.max(0, Math.min(length - 1, i))];
    box?.focus();
    box?.select();
  };

  // a whole code at once (paste, keyboard suggestion, "Paste code")
  const fill = (text: string) => {
    const d = digitsOnly(text, length);
    if (!d) return false;
    onChange(d);
    focus(d.length);
    return true;
  };

  const pasteFromClipboard = async () => {
    try {
      if (!fill(await navigator.clipboard.readText())) focus(value.length);
    } catch { focus(0); /* no permission: the user can still long-press and paste */ }
  };

  const put = (i: number, digit: string) => {
    const chars = value.split("");
    chars[i] = digit;
    onChange(chars.join("").slice(0, length));
  };

  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (value[i]) onChange(value.slice(0, i) + value.slice(i + 1)); // clear this box
      else if (i > 0) { onChange(value.slice(0, i - 1) + value.slice(i)); focus(i - 1); }
    } else if (e.key === "ArrowLeft") { e.preventDefault(); focus(i - 1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); focus(Math.min(i + 1, value.length)); }
  };

  return (
    <>
    <div className={`otp-row ${error ? "error" : ""}`} role="group" aria-label="One-time code" dir="ltr">
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          enterKeyHint="done"
          aria-label={`Digit ${i + 1}`}
          autoFocus={autoFocus && i === 0}
          value={value[i] ?? ""}
          onChange={(e) => {
            const typed = e.target.value;
            const d = digitsOnly(typed, length);
            const old = value[i] ?? "";
            // the keyboard's code suggestion or a paste lands here with several digits
            if (d.length > 2 || (d.length === 2 && !old)) { fill(typed); return; }
            // typed over a digit that was already there: keep the new one
            const digit = d.length === 2 ? (d[0] === old ? d[1] : d[0]) : d;
            if (!digit) { onChange(value.slice(0, i) + value.slice(i + 1)); return; }
            put(i, digit);
            focus(i + 1);
          }}
          onKeyDown={(e) => onKey(i, e)}
          onPaste={(e: ClipboardEvent<HTMLInputElement>) => { e.preventDefault(); fill(e.clipboardData.getData("text")); }}
          // the boxes fill in order: tapping an empty box after the first gap goes to the gap
          onFocus={(e) => { if (i > latest.current.length) focus(latest.current.length); else e.target.select(); }}
        />
      ))}
    </div>
    {"clipboard" in navigator && (
      <button type="button" className="chip otp-paste" onClick={pasteFromClipboard}>{t("otp.paste")}</button>
    )}
    </>
  );
}
