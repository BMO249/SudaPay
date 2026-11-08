import { useEffect } from "react";
import { useNavigate } from "react-router";

import { InstallCard } from "../../components/AppBanners";
import { Button } from "../../components/Button";
import { AppLogo } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { storage } from "../../lib/storage";

export default function Welcome() {
  const navigate = useNavigate();
  const { t, lang, setLang } = useI18n();

  useEffect(() => storage.set("sp.seenWelcome", "1"), []);

  return (
    <main className="screen center pad-x fullgrad">
      <button
        type="button"
        className="chip"
        style={{ position: "absolute", top: 18, insetInlineEnd: 18, background: "rgba(255,255,255,.15)", color: "#fff", borderColor: "rgba(255,255,255,.35)", fontFamily: "var(--font)" }}
        onClick={() => setLang(lang === "ar" ? "en" : "ar")}
      >
        {lang === "ar" ? "English" : "العربية"}
      </button>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div style={{ marginBottom: 26 }}><AppLogo size={116} /></div>
        <h1>{t("welcome.title")}</h1>
        <p className="sub" style={{ maxWidth: 320 }}>{t("welcome.sub")}</p>
      </div>
      <div style={{ width: "100%" }}>
        <InstallCard light />
        <Button variant="light" onClick={() => navigate("/language")}>{t("welcome.start")}</Button>
        <Button variant="plain" style={{ color: "#fff" }} onClick={() => navigate("/login")}>
          {t("welcome.haveAccount")}
        </Button>
        <p className="small" style={{ color: "rgba(255,255,255,.6)", marginTop: 6 }}>
          <span className="sim-tag" style={{ background: "rgba(255,255,255,.14)", color: "#fff" }}>{t("common.simulation")}</span>
        </p>
      </div>
    </main>
  );
}
