/* Form fields with label, hint and error message. */
import { useId, useState } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";

import { useI18n } from "../i18n/I18nProvider";
import { COUNTRIES, digitsOnly } from "../lib/format";
import type { Country } from "../lib/format";
import { storage } from "../lib/storage";
import { Icon } from "./Icon";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  error?: string | null;
  hint?: ReactNode;
};

export function FieldError({ id, error }: { id?: string; error?: string | null }) {
  if (!error) return null;
  return (
    <div className="field-error" id={id} role="alert">
      <Icon name="alert" size={15} />
      <span>{error}</span>
    </div>
  );
}

export function Field({ label, error, hint, id, ...rest }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <label htmlFor={inputId}>{label}</label>
      <input id={inputId} aria-invalid={!!error} aria-describedby={error ? inputId + "-err" : undefined} {...rest} />
      {hint && !error && <div className="field-hint">{hint}</div>}
      <FieldError id={inputId + "-err"} error={error} />
    </div>
  );
}

export function PasswordField({ label, error, hint, id, ...rest }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const [show, setShow] = useState(false);
  const { t } = useI18n();
  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <label htmlFor={inputId}>{label}</label>
      <div className="pass-wrap">
        <input id={inputId} type={show ? "text" : "password"} aria-invalid={!!error} {...rest} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? t("common.hidePassword") : t("common.showPassword")}>
          <Icon name={show ? "eyeoff" : "eye"} size={20} />
        </button>
      </div>
      {hint && !error && <div className="field-hint">{hint}</div>}
      <FieldError error={error} />
    </div>
  );
}

type PhoneProps = {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  hint?: ReactNode;
  autoFocus?: boolean;
  onEnter?: () => void;
};

/* Flags drawn inline (no image files). */
function Flag({ country }: { country: Country }) {
  if (country === "MY") {
    return (
      <svg width="20" height="14" viewBox="0 0 28 14" aria-hidden="true">
        {[0, 2, 4, 6, 8, 10, 12].map((y) => <rect key={y} y={y} width="28" height="1" fill="#CC0001" />)}
        {[1, 3, 5, 7, 9, 11, 13].map((y) => <rect key={y} y={y} width="28" height="1" fill="#fff" />)}
        <rect width="14" height="8" fill="#010066" />
        <circle cx="5.2" cy="4" r="3" fill="#FC0" /><circle cx="6.1" cy="4" r="2.5" fill="#010066" />
        <circle cx="10" cy="4" r="1.4" fill="#FC0" />
      </svg>
    );
  }
  return (
    <svg width="20" height="14" viewBox="0 0 30 20" aria-hidden="true">
      <rect width="30" height="20" fill="#fff" /><rect width="30" height="6.67" fill="#D21034" />
      <rect y="13.33" width="30" height="6.67" fill="#141414" /><path d="M0 0L11 10L0 20Z" fill="#007229" />
    </svg>
  );
}

const COUNTRY_KEY = "sp.country";

/** First choice: the last country used on this device, else a guess from the time zone. */
function defaultCountry(): Country {
  const saved = storage.get(COUNTRY_KEY);
  if (saved === "SD" || saved === "MY") return saved;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz === "Asia/Kuala_Lumpur" || tz === "Asia/Kuching") return "MY";
  } catch { /* old browser */ }
  return "SD";
}

/** Phone number with a country choice (Sudan +249 or Malaysia +60).
    onChange gives: Sudan "0912345678" (as typed), Malaysia "+60123456789".
    Both forms are accepted by the server. */
export function PhoneField({ label, value, onChange, error, hint, autoFocus, onEnter }: PhoneProps) {
  const id = useId();
  const { t } = useI18n();
  const [picked, setPicked] = useState<Country>(() => (value.startsWith("+60") ? "MY" : defaultCountry()));
  // a typed number tells its country (+60... = Malaysia); the choice matters only when empty
  const country: Country = value ? (value.startsWith("+60") ? "MY" : "SD") : picked;
  const shown = country === "MY" ? (value ? "0" + value.slice(3) : "") : value;

  const emit = (typed: string, c: Country) => {
    let all = digitsOnly(typed, 16);
    if (all.startsWith("00")) all = all.slice(2);          // 00249... / 0060...
    // a number with the country code: Sudan local numbers never start with 2 or 6, Malaysia ones never with 2 or 6
    if (all.startsWith("249") && all.length >= 12) {
      setPicked("SD");
      onChange("0" + all.slice(3).replace(/^0/, "").slice(0, 9)); // +249 0912... -> 0912...
      return;
    }
    if (all.startsWith("60") && all.length >= 11) {
      setPicked("MY");
      onChange("+60" + all.slice(2).replace(/^0/, "").slice(0, 10));
      return;
    }
    const intl = all.startsWith("2") || all.startsWith("6"); // still typing a country code
    const d = intl ? all.slice(0, 14) : digitsOnly(typed, COUNTRIES[c].maxLocal);
    if (c === "MY" && !intl) onChange(d ? "+60" + d.replace(/^0/, "") : "");
    else onChange(d);
  };
  const choose = (c: Country) => {
    setPicked(c);
    storage.set(COUNTRY_KEY, c);
    emit(shown, c);
  };

  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <div className="phone-row">
        <span className="cc">
          <Flag country={country} />
          <select aria-label={t("common.country")} value={country}
                  onChange={(e) => choose(e.target.value as Country)}>
            <option value="SD">{COUNTRIES.SD.code}</option>
            <option value="MY">{COUNTRIES.MY.code}</option>
          </select>
        </span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder={COUNTRIES[country].example}
          value={shown}
          autoFocus={autoFocus}
          aria-invalid={!!error}
          onChange={(e) => emit(e.target.value, country)}
          onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
        />
      </div>
      {hint && !error && <div className="field-hint">{hint}</div>}
      <FieldError error={error} />
    </div>
  );
}
