/* Page layout pieces: flag ribbon, gradient header (Hero), back button. */
import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";

import { useI18n } from "../i18n/I18nProvider";
import { Icon } from "./Icon";

export function Ribbon() {
  return <div className="ribbon" aria-hidden="true" />;
}

type ScreenProps = { children: ReactNode; nav?: boolean; className?: string; ribbon?: boolean };

/** One page. nav = leave space for the bottom navigation. */
export function Screen({ children, nav = false, className = "", ribbon = true }: ScreenProps) {
  return (
    <>
      {ribbon && <Ribbon />}
      <main className={`screen ${nav ? "with-nav" : ""} ${className}`}>{children}</main>
    </>
  );
}

export function BackButton({ to, dark = false, label, onClick }: { to?: string; dark?: boolean; label?: string; onClick?: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();
  // "default" = this is the first page of the tab (opened by a link or typed), so there is no page to go back to
  const goBack = () => (location.key === "default" ? navigate("/", { replace: true }) : navigate(-1));
  return (
    <button
      type="button"
      className={`back ${dark ? "dark" : ""}`}
      onClick={() => (onClick ? onClick() : to ? navigate(to) : goBack())}
    >
      <Icon name="arrl" className="flip-rtl" />
      <span>{label ?? t("common.back")}</span>
    </button>
  );
}

type HeroProps = {
  title?: ReactNode;
  sub?: ReactNode;
  back?: boolean | string; // true = go back, string = go to this path
  onBack?: () => void;     // a step inside the same page: go one step back
  tall?: boolean;
  end?: ReactNode; // something on the right (left in Arabic)
  children?: ReactNode;
};

/** Red gradient header used on most screens */
export function Hero({ title, sub, back, onBack, tall, end, children }: HeroProps) {
  back = back || !!onBack;
  return (
    <header className={`hero ${tall ? "tall" : ""}`}>
      {(back || end) && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 40 }}>
          {back ? <BackButton to={typeof back === "string" ? back : undefined} onClick={onBack} /> : <span />}
          {end}
        </div>
      )}
      {title && <h1 style={{ marginTop: back ? 4 : 10 }}>{title}</h1>}
      {sub && <p className="sub">{sub}</p>}
      {children}
    </header>
  );
}

export function AppLogo({ size = 64 }: { size?: number }) {
  return (
    <div className="applogo" style={{ width: size, height: size }} aria-label="SudaPay">
      <b style={{ fontSize: size * 0.22 }}>Suda</b>
      <i style={{ fontSize: size * 0.17 }}>Pay</i>
    </div>
  );
}

/** 8-step registration progress bar (red to green) */
export function Steps({ step, total = 8 }: { step: number; total?: number }) {
  const { lang } = useI18n();
  return (
    <>
      <div className="steps" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step}>
        {Array.from({ length: total }, (_, i) => <i key={i} className={i < step ? "f" : ""} />)}
      </div>
      <div className="steps-label">
        {lang === "ar" ? `الخطوة ${step} من ${total}` : `Step ${step} of ${total}`}
      </div>
    </>
  );
}
