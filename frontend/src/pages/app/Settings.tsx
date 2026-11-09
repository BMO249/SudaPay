/* Profile, language, appearance, links, logout. Used by every role. */
import { useEffect, useState } from "react";
import { Link } from "react-router";

import { useAuth } from "../../auth/AuthProvider";
import { InstallCard } from "../../components/AppBanners";
import { Button } from "../../components/Button";
import { Notice, Sheet } from "../../components/Feedback";
import { Icon } from "../../components/Icon";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { initials, prettyPhone } from "../../lib/format";
import { getTheme, setTheme } from "../../lib/theme";
import type { Theme } from "../../lib/theme";
import { authApi } from "../../api/endpoints";
import { ChangePasswordSheet, ChangePinSheet, DeleteAccountSheet, ForgotPinSheet } from "./SecuritySheets";

export default function Settings() {
  const { t, lang, setLang } = useI18n();
  const { user, logout } = useAuth();
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const [askLogout, setAskLogout] = useState(false);
  // #forgot-pin in the address opens "Forgot PIN" (from the PIN screen, after logging in with the password)
  const [sheet, setSheet] = useState<"pin" | "password" | "delete" | "forgotPin" | null>(
    () => (window.location.hash === "#forgot-pin" ? "forgotPin" : null));
  const [supportEmail, setSupportEmail] = useState<string | null>(null);
  useEffect(() => { authApi.appInfo().then((i) => setSupportEmail(i.support_email)).catch(() => {}); }, []);

  const chooseTheme = (th: Theme) => {
    setTheme(th);
    setThemeState(th);
  };

  if (!user) return null;
  return (
    <Screen>
      <Hero back title={t("settings.title")} />
      <div className="pad-x">
        <div className="card profile-card">
          <div className="av g" style={{ width: 56, height: 56, fontSize: 18 }}>{initials(user.full_name)}</div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{user.full_name}</div>
            <div className="small muted mono">{prettyPhone(user.phone_local)}</div>
            <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              {user.is_verified && <span className="badge"><Icon name="shield" /> {t("settings.verified")}</span>}
              {user.is_merchant && <span className="badge grey"><Icon name="store" /> {t("settings.merchant")}</span>}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="label">{t("settings.language")}</div>
          <div className="seg" style={{ marginTop: 6 }}>
            <button type="button" lang="ar" className={lang === "ar" ? "on" : ""} onClick={() => setLang("ar")}>العربية</button>
            <button type="button" lang="en" className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>English</button>
          </div>
          <div className="label" style={{ marginTop: 16 }}>{t("settings.theme")}</div>
          <div className="seg" style={{ marginTop: 6 }}>
            {(["light", "dark", "system"] as Theme[]).map((th) => (
              <button type="button" key={th} className={theme === th ? "on" : ""} onClick={() => chooseTheme(th)}>
                {t(th === "light" ? "settings.themeLight" : th === "dark" ? "settings.themeDark" : "settings.themeSystem")}
              </button>
            ))}
          </div>
        </div>

        <div className="list" style={{ marginTop: 14 }}>
          <div className="tx" style={{ cursor: "default" }}>
            <div className="av k"><Icon name="user" /></div>
            <div style={{ minWidth: 0 }}>
              <div className="who">{t("settings.email")}</div>
              <div className="when" dir="ltr" style={{ textAlign: "start" }}>{user.email}</div>
            </div>
          </div>
          {user?.role === "admin" && (
            <Link to="/admin" className="tx">
              <div className="av g"><Icon name="chart" /></div>
              <div><div className="who">{t("admin.title")}</div><div className="when">{t("admin.openText")}</div></div>
              <span className="chev"><Icon name="chevr" className="flip-rtl" size={17} /></span>
            </Link>
          )}
          <Link to="/sms" className="tx">
            <div className="av k"><Icon name="sms" /></div>
            <div><div className="who">{t("settings.smsSim")}</div><div className="when">{t("settings.smsSimText")}</div></div>
            <span className="chev"><Icon name="chevr" className="flip-rtl" size={17} /></span>
          </Link>
          <button type="button" className="tx row-btn" onClick={() => setSheet("pin")}>
            <div className="av k"><Icon name="key" /></div>
            <div><div className="who">{t("security.changePin")}</div><div className="when">{t("security.changePinText")}</div></div>
            <span className="chev"><Icon name="chevr" className="flip-rtl" size={17} /></span>
          </button>
          <button type="button" className="tx row-btn" onClick={() => setSheet("password")}>
            <div className="av k"><Icon name="lock" /></div>
            <div><div className="who">{t("security.changePassword")}</div><div className="when">{t("security.changePasswordText")}</div></div>
            <span className="chev"><Icon name="chevr" className="flip-rtl" size={17} /></span>
          </button>
          <div className="tx" style={{ cursor: "default" }}>
            <div className="av k"><Icon name="shield" /></div>
            <div><div className="who">{t("settings.security")}</div><div className="when">{t("settings.securityText")}</div></div>
          </div>
        </div>

        <div className="list" style={{ marginTop: 14 }}>
          {supportEmail && (
            <a href={`mailto:${supportEmail}?subject=SudaPay%20support`} className="tx">
              <div className="av k"><Icon name="info" /></div>
              <div style={{ minWidth: 0 }}><div className="who">{t("help.title")}</div><div className="when" dir="ltr" style={{ textAlign: "start" }}>{supportEmail}</div></div>
              <span className="chev"><Icon name="chevr" className="flip-rtl" size={17} /></span>
            </a>
          )}
          <Link to="/privacy-policy" className="tx">
            <div className="av k"><Icon name="shield" /></div>
            <div><div className="who">{t("legal.privacy")}</div></div>
            <span className="chev"><Icon name="chevr" className="flip-rtl" size={17} /></span>
          </Link>
          <Link to="/terms" className="tx">
            <div className="av k"><Icon name="receipt" /></div>
            <div><div className="who">{t("legal.terms")}</div></div>
            <span className="chev"><Icon name="chevr" className="flip-rtl" size={17} /></span>
          </Link>
          {user.role === "customer" && !user.is_merchant && (
            <button type="button" className="tx row-btn" onClick={() => setSheet("delete")}>
              <div className="av r"><Icon name="x" /></div>
              <div><div className="who" style={{ color: "var(--red)" }}>{t("delete.title")}</div><div className="when">{t("delete.short")}</div></div>
            </button>
          )}
        </div>

        <InstallCard />

        <Notice>
          <b>{t("settings.about")}</b> · {t("settings.version", { v: "1.0.0" })}
        </Notice>

        <Button variant="ghost" icon="logout" onClick={() => setAskLogout(true)}>{t("session.logout")}</Button>
      </div>

      <ChangePinSheet open={sheet === "pin"} onClose={() => setSheet(null)} onForgot={() => setSheet("forgotPin")} />
      <ForgotPinSheet open={sheet === "forgotPin"} onClose={() => { setSheet(null); if (window.location.hash) window.history.replaceState(null, "", "/settings"); }} />
      <ChangePasswordSheet open={sheet === "password"} onClose={() => setSheet(null)} />
      <DeleteAccountSheet open={sheet === "delete"} onClose={() => setSheet(null)} onDeleted={() => logout("user")} />

      <Sheet open={askLogout} onClose={() => setAskLogout(false)} label={t("session.logout")}>
        <div style={{ textAlign: "center" }}>
          <div className="icon-circle"><Icon name="logout" /></div>
          <h2>{t("settings.logoutConfirm")}</h2>
          <Button onClick={() => logout("user")}>{t("session.logout")}</Button>
          <Button variant="plain" onClick={() => setAskLogout(false)}>{t("common.cancel")}</Button>
        </div>
      </Sheet>
    </Screen>
  );
}
