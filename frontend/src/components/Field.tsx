/* Form fields with label, hint and error message. */
import { useId, useState } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";

import { useI18n } from "../i18n/I18nProvider";
import { digitsOnly } from "../lib/format";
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

/** Sudan phone: shows +249 and accepts 0912345678 or 912345678 */
export function PhoneField({ label, value, onChange, error, hint, autoFocus, onEnter }: PhoneProps) {
  const id = useId();
  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <div className="phone-row">
        <span className="cc" aria-hidden="true">
          <svg width="20" height="14" viewBox="0 0 30 20" aria-hidden="true">
            <rect width="30" height="20" fill="#fff" /><rect width="30" height="6.67" fill="#D21034" />
            <rect y="13.33" width="30" height="6.67" fill="#141414" /><path d="M0 0L11 10L0 20Z" fill="#007229" />
          </svg>
          +249
        </span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="0912345678"
          value={value}
          autoFocus={autoFocus}
          aria-invalid={!!error}
          onChange={(e) => onChange(digitsOnly(e.target.value, 10))}
          onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
        />
      </div>
      {hint && !error && <div className="field-hint">{hint}</div>}
      <FieldError error={error} />
    </div>
  );
}
