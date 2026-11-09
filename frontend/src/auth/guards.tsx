/* Route guards and the layout for logged-in pages. */
import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";

import type { Role } from "../api/types";
import { getDevice } from "../lib/device";
import { homeFor } from "../lib/roles";
import { usersApi } from "../api/endpoints";
import { BottomNav } from "../components/BottomNav";
import { Button } from "../components/Button";
import { PageLoading, Sheet } from "../components/Feedback";
import { Icon } from "../components/Icon";
import { useI18n } from "../i18n/I18nProvider";
import { useAuth } from "./AuthProvider";


/** Only for logged-in users. Others go to /login. */
export function RequireAuth({ roles }: { roles?: Role[] }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === "loading") return <PageLoading />;
  // a remembered phone opens with the PIN, others log in with phone and password
  if (status !== "authed" || !user) return <Navigate to={getDevice() ? "/unlock" : "/login"} replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}

/** Only for visitors (welcome, register, login). Logged-in users go home. */
export function GuestOnly() {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === "loading") return <PageLoading />;
  if (status === "authed") {
    // after login: go back to the page the customer wanted, else to their home
    const from = (location.state as { from?: string } | null)?.from;
    const target = from && from !== "/" && (user?.role === "customer" || user?.role === "admin") ? from : homeFor(user?.role);
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}

/** Customer pages with the bottom navigation */
export function AppLayout() {
  return (
    <>
      <Outlet />
      <BottomNav />
    </>
  );
}

/** Keeps the app language and the account language the same. */
export function LanguageSync() {
  const { user, updateUser, status } = useAuth();
  const { lang, setLang } = useI18n();

  // after login: use the language saved on the account
  useEffect(() => {
    if (status === "authed" && user) setLang(user.language);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, user?.user_id]);

  // when the user changes language while logged in: save it on the account
  useEffect(() => {
    if (status === "authed" && user && user.language !== lang) {
      usersApi.setLanguage(lang).then(updateUser).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);
  return null;
}

/** "Are you still there?" after 9 minutes without activity */
export function IdleWarning() {
  const { idleSecondsLeft, stayActive, logout } = useAuth();
  const { t } = useI18n();
  return (
    <Sheet open={idleSecondsLeft !== null} onClose={stayActive} label={t("session.idleTitle")}>
      <div style={{ textAlign: "center" }}>
        <div className="icon-circle"><Icon name="clock" /></div>
        <h2>{t("session.idleTitle")}</h2>
        <p className="sub">{t("session.idleText", { seconds: idleSecondsLeft ?? 0 })}</p>
        <Button onClick={stayActive}>{t("session.stay")}</Button>
        <Button variant="plain" onClick={() => logout("user")}>{t("session.logout")}</Button>
      </div>
    </Sheet>
  );
}
