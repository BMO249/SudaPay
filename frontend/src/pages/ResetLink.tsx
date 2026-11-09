/* The link from the password reset email: /reset?t=...
   The link works once. After it, the user enters the PIN and a new password (Forgot page, last step). */
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { authApi } from "../api/endpoints";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { Screen } from "../components/Screen";
import { useI18n } from "../i18n/I18nProvider";
import { useErrorText } from "../lib/errors";
import { session } from "../lib/storage";

export default function ResetLink() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const [params] = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // the link works once: never send it twice
    started.current = true;
    const token = params.get("t") ?? "";
    // hide the link from the address bar and the history
    window.history.replaceState(null, "", "/reset");
    authApi.emailVerify(token)
      .then((r) => {
        session.set("sp.forgot", JSON.stringify({ step: "new", phone: "", token: r.reset_token }));
        navigate("/forgot", { replace: true });
      })
      .catch((e) => setError(errText(e)));
  }, [params, navigate, errText]);

  return (
    <Screen className="center pad-x">
      {error ? (
        <>
          <div className="icon-circle"><Icon name="alert" /></div>
          <h1>{t("forgot.linkBad")}</h1>
          <p className="sub" style={{ maxWidth: 320 }}>{error}</p>
          <Button onClick={() => navigate("/forgot", { replace: true })}>{t("forgot.title")}</Button>
        </>
      ) : (
        <div className="spin" aria-label={t("common.loading")} />
      )}
    </Screen>
  );
}
