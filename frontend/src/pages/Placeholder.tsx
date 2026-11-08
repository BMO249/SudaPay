/* Temporary page used while a screen is not built yet. Removed in phase 7. */
import { Hero, Screen } from "../components/Screen";
import { EmptyState } from "../components/Feedback";
import { useI18n } from "../i18n/I18nProvider";

export default function Placeholder({ title, nav = false }: { title: string; nav?: boolean }) {
  const { t } = useI18n();
  return (
    <Screen nav={nav}>
      <Hero title={title} back />
      <EmptyState icon="settings" title={title} text={t("placeholder.soon")} />
    </Screen>
  );
}
