/* Open the app on a remembered phone: only the 6-digit PIN.
   "Another account" forgets this phone and goes to the normal login. */
import { useState } from "react";
import { Navigate, useNavigate } from "react-router";

import { ApiError } from "../api/client";
import { authApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthProvider";
import { Notice } from "../components/Feedback";
import { PinPad } from "../components/PinPad";
import { AppLogo, Screen } from "../components/Screen";
import { useI18n } from "../i18n/I18nProvider";
import { forgetDevice, getDevice } from "../lib/device";
import { useErrorText } from "../lib/errors";
import { initials, prettyPhone } from "../lib/format";

export default function Unlock() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const { signIn, logoutReason } = useAuth();
  const [device] = useState(getDevice);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!device) return <Navigate to="/login" replace />;

  const other = () => {
    forgetDevice();
    navigate("/login", { replace: true });
  };

  const unlock = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      signIn(await authApi.pinLogin(device.token, value), false); // GuestOnly then opens the home page
    } catch (e) {
      if (e instanceof ApiError && e.code === "DEVICE_EXPIRED") {
        forgetDevice(); // password changed or too long ago: log in with the password once
        navigate("/login", { replace: true });
        return;
      }
      setError(errText(e));
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  const firstName = device.name.split(" ")[0];
  return (
    <Screen className="pad-x unlock">
      <div className="unlock-top">
        <AppLogo size={56} />
        <div className="av unlock-av">{initials(device.name)}</div>
        <h1>{t("unlock.hello", { name: firstName })}</h1>
        <p className="sub">{t("unlock.sub")} <span dir="ltr" className="mono">{prettyPhone(device.phone)}</span></p>
      </div>
      {logoutReason === "idle" && <Notice>{t("session.loggedOutIdle")}</Notice>}
      <PinPad value={pin} onChange={(v) => { setPin(v); setError(null); }} onComplete={unlock} error={!!error} disabled={busy} />
      {error && <p className="field-error" role="alert" style={{ justifyContent: "center" }}>{error}</p>}
      <div className="unlock-links">
        <button type="button" className="link" onClick={() => navigate("/login", { state: { from: "/settings#forgot-pin" } })}>{t("security.forgotPin")}</button>
        <button type="button" className="link" onClick={() => navigate("/login")}>{t("unlock.password")}</button>
        <button type="button" className="link" onClick={other}>{t("unlock.other")}</button>
      </div>
    </Screen>
  );
}
