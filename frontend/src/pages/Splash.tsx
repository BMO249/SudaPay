/* First screen: full flag gradient and the logo. Moves on after 1.6 s or on tap. */
import { useEffect } from "react";
import { useNavigate } from "react-router";

import { useAuth } from "../auth/AuthProvider";
import { homeFor } from "../lib/roles";
import { useI18n } from "../i18n/I18nProvider";
import { getDevice } from "../lib/device";
import { storage } from "../lib/storage";

export default function Splash() {
  const navigate = useNavigate();
  const { status, user } = useAuth();
  const { t } = useI18n();

  const next = () => {
    if (status === "authed") navigate(homeFor(user?.role), { replace: true });
    // people who used the app before go straight to login
    // a remembered phone opens with the PIN; people who used the app before go to login
    else if (getDevice()) navigate("/unlock", { replace: true });
    else navigate(storage.get("sp.seenWelcome") ? "/login" : "/welcome", { replace: true });
  };

  useEffect(() => {
    if (status === "loading") return;
    const timer = setTimeout(next, 1600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  return (
    <main className="screen center splash" onClick={next} role="button" tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && next()} aria-label="SudaPay">
      <div className="splash-logo">
        <b>Suda</b>
        <i>Pay</i>
        <s>E-WALLET</s>
      </div>
      <p className="tagline">{t("app.tagline")}</p>
    </main>
  );
}
