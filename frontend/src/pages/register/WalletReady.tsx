/* Last registration screen: the wallet exists and has the welcome balance.
   The user is logged in when they press the button (then the app opens Home). */
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router";

import { setToken } from "../../api/client";
import { walletApi } from "../../api/endpoints";
import type { TokenOut } from "../../api/types";
import { useAuth } from "../../auth/AuthProvider";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { money } from "../../lib/format";
import { useReg } from "./RegisterFlow";

export default function WalletReady() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const { reset } = useReg();
  const auth = (useLocation().state as { auth?: TokenOut } | null)?.auth;
  const [balance, setBalance] = useState<string | null>(null);

  useEffect(() => {
    reset(); // registration finished: forget the saved form data
    if (!auth) return;
    setToken(auth.access_token);
    walletApi.get().then((w) => setBalance(w.balance)).catch(() => {});
  }, [auth, reset]);

  if (!auth) return <Navigate to="/login" replace />; // page was reloaded: just log in

  return (
    <Screen className="center pad-x">
      <div className="icon-circle ok"><Icon name="wallet" /></div>
      <h1>{t("reg.done.title")}</h1>
      <p className="sub">
        {t("reg.done.sub", { name: auth.user.full_name.split(" ")[0], amount: money(balance ?? "10000") })}
      </p>
      {balance && <p className="mono" style={{ fontSize: 30, fontWeight: 600, marginTop: 14, color: "var(--green)" }}>{money(balance)}</p>}
      <div style={{ width: "100%", marginTop: 24 }}>
        <Button variant="green" onClick={() => signIn(auth)}>{t("reg.done.go")}</Button>
      </div>
    </Screen>
  );
}
