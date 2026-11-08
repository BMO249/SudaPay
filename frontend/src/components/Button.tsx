import type { ButtonHTMLAttributes, ReactNode } from "react";

import { Icon } from "./Icon";
import type { IconName } from "./Icon";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "green" | "light" | "plain";
  loading?: boolean;
  icon?: IconName;
  children: ReactNode;
};

/** Main button. While loading it shows a spinner and cannot be pressed twice. */
export function Button({ variant = "primary", loading = false, icon, children, disabled, className = "", ...rest }: Props) {
  const cls = variant === "primary" ? "btn" : `btn ${variant}`;
  return (
    <button
      type="button"
      className={`${cls} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="btn-spin" aria-hidden="true" /> : icon && <Icon name={icon} />}
      <span>{children}</span>
    </button>
  );
}
