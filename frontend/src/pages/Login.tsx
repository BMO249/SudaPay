import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";

import { authApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthProvider";
import { Button } from "../components/Button";
import { Notice } from "../components/Feedback";
import { FieldError, PasswordField, PhoneField } from "../components/Field";
import { AppLogo, Screen } from "../components/Screen";
import { useI18n } from "../i18n/I18nProvider";
import { useErrorText } from "../lib/errors";
import { isSudanMobile } from "../lib/format";

// Demo helper. Set VITE_DEMO_MODE=false for a real launch.
const DEMO = import.meta.env.VITE_DEMO_MODE !== "false";

export default function Login() {
  const { t, lang, setLang } = useI18n();
  const errText = useErrorText();
  const { signIn, logoutReason, clearLogoutReason } = useAuth();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const login = async (p = phone, pw = password) => {
    setError(null);
    if (!isSudanMobile(p)) {
      setPhoneError(t("val.phone"));
      return;
    }
    setPhoneError(null);
    if (!pw) {
      setError(t("val.required"));
      return;
    }
    setBusy(true);
    try {
      const res = await authApi.login(p, pw);
      clearLogoutReason();
      signIn(res); // GuestOnly then opens the right page for this user
    } catch (e) {
      setError(errText(e));
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    login();
  };

  return (
    <Screen className="pad-x">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
        <AppLogo size={52} />
        <button type="button" className="chip" style={{ fontFamily: "var(--font)" }}
                onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
          {lang === "ar" ? "English" : "العربية"}
        </button>
      </div>

      <h1 className="h-acc" style={{ marginTop: 22 }}>{t("login.title")}</h1>
      <p className="sub">{t("login.sub")}</p>

      {logoutReason === "idle" && <Notice>{t("session.loggedOutIdle")}</Notice>}
      {logoutReason === "expired" && <Notice>{t("session.expired")}</Notice>}

      <form onSubmit={submit} noValidate className="grow">
        <PhoneField label={t("reg.phone.label")} value={phone} onChange={setPhone} error={phoneError} autoFocus />
        <PasswordField label={t("reg.personal.password")} value={password} autoComplete="current-password"
                       onChange={(e) => setPassword(e.target.value)} />
        <FieldError error={error} />
        <p className="small muted" style={{ marginTop: 12, lineHeight: 1.6 }}>{t("login.forgot")}</p>

        <div className="bottom-actions">
          <Button type="submit" loading={busy}>{t("login.button")}</Button>
          {DEMO && (
            <Button variant="ghost" icon="user" disabled={busy}
                    onClick={() => { setPhone("0911111111"); setPassword("Demo1234"); login("0911111111", "Demo1234"); }}>
              {t("login.demo")}
            </Button>
          )}
          {DEMO && <p className="small muted" style={{ textAlign: "center", marginTop: 8 }} dir="auto">{t("login.demoHint")}</p>}
          <p style={{ textAlign: "center", marginTop: 16, fontSize: 14 }}>
            {t("login.noAccount")}{" "}
            <Link to="/language" style={{ color: "var(--red)", fontWeight: 700 }}>{t("login.register")}</Link>
          </p>
        </div>
      </form>
    </Screen>
  );
}
