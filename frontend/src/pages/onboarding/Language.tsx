import { useNavigate } from "react-router";

import { Icon } from "../../components/Icon";
import { BackButton, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import type { Lang } from "../../i18n/I18nProvider";

export default function Language() {
  const navigate = useNavigate();
  const { t, lang, setLang } = useI18n();

  const choose = (l: Lang) => {
    setLang(l);
    navigate("/privacy");
  };

  return (
    <Screen className="pad-x">
      <BackButton dark to="/welcome" />
      <h1 className="h-acc">{t("language.title")}</h1>
      <p className="sub">{t("language.sub")}</p>
      <div className="choice">
        <button type="button" lang="ar" className={lang === "ar" ? "sel" : ""} onClick={() => choose("ar")}>
          <Icon name="globe" /> العربية <span className="end">{lang === "ar" && <Icon name="check" />}</span>
        </button>
        <button type="button" lang="en" className={lang === "en" ? "sel" : ""} onClick={() => choose("en")}>
          <Icon name="globe" /> English <span className="end">{lang === "en" && <Icon name="check" />}</span>
        </button>
      </div>
    </Screen>
  );
}
