/* Notifications (opened from the bell). Tap one: mark it read and open the transaction. */
import { useNavigate } from "react-router";

import { notificationsApi } from "../../api/endpoints";
import type { Notification } from "../../api/types";
import { Button } from "../../components/Button";
import { EmptyState, PageLoading } from "../../components/Feedback";
import { Icon } from "../../components/Icon";
import { Hero, Screen } from "../../components/Screen";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { shortDate } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";

export default function Notifications() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const errText = useErrorText();
  const { data, error, loading, reload, setData } = useLoad(() => notificationsApi.list(), [], 20_000);

  const open = async (n: Notification) => {
    if (!n.is_read) {
      setData((d) => d && {
        unread_count: Math.max(0, d.unread_count - 1),
        items: d.items.map((x) => (x.notification_id === n.notification_id ? { ...x, is_read: true } : x)),
      });
      notificationsApi.markRead(n.notification_id).catch(() => {});
    }
    if (n.transaction_id) navigate(`/tx/${n.transaction_id}`);
  };

  const markAll = async () => {
    await notificationsApi.markAllRead();
    reload(true);
  };

  return (
    <Screen>
      <Hero back title={t("notif.title")}
            end={data && data.unread_count > 0 ? <span className="badge">{t("notif.unread", { n: data.unread_count })}</span> : undefined} />
      <div className="pad-x" style={{ marginTop: 14 }}>
        {loading && !data && <PageLoading />}
        {error && !data ? <div className="empty"><p>{errText(error)}</p><Button variant="ghost" onClick={() => reload()}>{t("common.retry")}</Button></div> : null}
        {data && data.items.length === 0 && <EmptyState icon="bell" title={t("notif.empty")} text={t("notif.emptyText")} />}
        {data && data.items.length > 0 && (
          <>
            {data.unread_count > 0 && (
              <Button variant="plain" icon="check" onClick={markAll} style={{ width: "auto", marginInlineStart: "auto" }}>{t("notif.markAll")}</Button>
            )}
            <div className="list">
              {data.items.map((n) => (
                <button type="button" key={n.notification_id} className={`tx notif ${n.is_read ? "" : "unread"}`} onClick={() => open(n)}>
                  <div className={`av ${n.is_read ? "k" : "g"}`}><Icon name={n.transaction_id ? "wallet" : "bell"} /></div>
                  <div style={{ flex: 1 }}>
                    <div className="notif-text">{n.message}</div>
                    <div className="when">{shortDate(n.created_at, lang, { today: t("common.today"), yesterday: t("common.yesterday") })}</div>
                  </div>
                  {!n.is_read && <span className="unread-dot" aria-label="new" />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  );
}
