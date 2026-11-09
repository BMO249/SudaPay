/* Dashboard: balance, quick actions, services, recent transactions. */
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { requestsApi, walletApi } from "../../api/endpoints";
import { useAuth } from "../../auth/AuthProvider";
import { Button } from "../../components/Button";
import { EmptyState, Notice } from "../../components/Feedback";
import { Icon } from "../../components/Icon";
import type { IconName } from "../../components/Icon";
import { Screen } from "../../components/Screen";
import { TxRow, TxSkeleton } from "../../components/TxRow";
import { useI18n } from "../../i18n/I18nProvider";
import type { TKey } from "../../i18n/en";
import { useErrorText } from "../../lib/errors";
import { initials, money } from "../../lib/format";
import { storage } from "../../lib/storage";
import { useLoad } from "../../lib/useLoad";

const SERVICES: { to: string; icon: IconName; label: TKey; tone: "r" | "g" | "k" }[] = [
  { to: "/reload", icon: "cash", label: "svc.reload", tone: "g" },
  { to: "/bills", icon: "bolt", label: "svc.bills", tone: "r" },
  { to: "/airtime", icon: "phone", label: "svc.airtime", tone: "k" },
  { to: "/requests", icon: "request", label: "svc.request", tone: "g" },
  { to: "/requests/split", icon: "split", label: "svc.split", tone: "r" },
  { to: "/sms", icon: "sms", label: "svc.sms", tone: "k" },
];

function greetingKey(): TKey {
  const h = new Date().getHours();
  return h < 12 ? "home.morning" : h < 17 ? "home.afternoon" : "home.evening";
}

export default function Home() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errText = useErrorText();
  const { user } = useAuth();
  const [hidden, setHidden] = useState(() => storage.get("sp.hideBalance") === "1");
  // refresh every 15 s so money received from others appears by itself
  const { data, error, loading, reload } = useLoad(() => walletApi.overview(), [], 15_000);
  const { data: pending } = useLoad(() => requestsApi.list("incoming", "pending"), [], 30_000);

  const toggle = () => {
    setHidden((h) => {
      storage.set("sp.hideBalance", h ? "0" : "1");
      return !h;
    });
  };

  const unread = data?.unread_notifications ?? 0;
  const firstName = user?.full_name.split(" ")[0] ?? "";

  return (
    <Screen nav>
      <header className="hero tall">
        <div className="dash-top">
          <Link to="/settings" className="dash-user" aria-label={t("settings.title")}>
            <span className="av dash-av">{initials(user?.full_name ?? "")}</span>
            <span>
              <span className="dash-hello">{t(greetingKey())}</span>
              <span className="dash-name">{firstName}</span>
            </span>
          </Link>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button type="button" className="icon-btn" onClick={() => navigate("/notifications")}
                    aria-label={t("notif.title") + (unread ? ` (${t("notif.unread", { n: unread })})` : "")}>
              <Icon name="bell" />
              {unread > 0 && <span className="dot" dir="ltr">{unread > 9 ? "9+" : unread}</span>}
            </button>
            <button type="button" className="icon-btn" onClick={() => navigate("/settings")} aria-label={t("settings.title")}>
              <Icon name="settings" />
            </button>
            <button type="button" className="add-money" onClick={() => navigate("/reload")}>
              <Icon name="plus" size={15} /> {t("home.addMoney")}
            </button>
          </div>
        </div>

        <div className="asset-lbl">
          <span>{t("home.balance")}</span>
          <button type="button" onClick={toggle} aria-label={hidden ? t("home.showBalance") : t("home.hideBalance")}>
            <Icon name={hidden ? "eyeoff" : "eye"} size={17} />
          </button>
        </div>
        <div className="asset-amt" aria-live="polite">
          {data ? (
            <>
              <small>{t("common.sdg")}</small> {hidden ? "••••••" : money(data.wallet.balance)}
            </>
          ) : (
            <span className="skel skel-light" style={{ display: "inline-block", width: 190, height: 34, borderRadius: 8 }} />
          )}
        </div>
      </header>

      <div className="quick">
        <Link to="/send" className="q1"><b><Icon name="send" /></b><span>{t("home.send")}</span></Link>
        <Link to="/scan" className="q2"><b><Icon name="scan" /></b><span>{t("home.scan")}</span></Link>
        <Link to="/pay-shop" className="q4"><b><Icon name="store" /></b><span>{t("home.payShop")}</span></Link>
        <Link to="/receive" className="q3"><b><Icon name="qr" /></b><span>{t("home.myqr")}</span></Link>
      </div>

      <div className="pad-x">
        {data && !data.wallet.is_active && <Notice kind="error">{t("home.frozen")}</Notice>}
        {user?.role === "admin" && (
          <Link to="/admin" className="notice" style={{ textDecoration: "none" }}>
            <Icon name="chart" />
            <div style={{ flex: 1 }}><b>{t("admin.title")}</b> · {t("admin.openText")}</div>
            <Icon name="chevr" className="flip-rtl" size={18} />
          </Link>
        )}
        {pending && pending.length > 0 && (
          <Link to="/requests" className="notice" style={{ textDecoration: "none" }}>
            <Icon name="request" />
            <div style={{ flex: 1 }}>{t("home.pendingRequests", { n: pending.length })}</div>
            <Icon name="chevr" className="flip-rtl" size={18} />
          </Link>
        )}
      </div>

      <div className="sec-title"><h2>{t("home.services")}</h2></div>
      <div className="services pad-x">
        {user?.is_merchant && (
          <Link to="/collect" className="svc g">
            <b><Icon name="scan" /></b>
            <span>{t("svc.collect")}</span>
          </Link>
        )}
        {SERVICES.map((s) => (
          <Link key={s.to} to={s.to} className={`svc ${s.tone}`}>
            <b><Icon name={s.icon} /></b>
            <span>{t(s.label)}</span>
          </Link>
        ))}
      </div>

      <div className="sec-title">
        <h2>{t("home.recent")}</h2>
        <Link to="/activity">{t("common.seeAll")}</Link>
      </div>
      <div className="pad-x">
        <div className="list">
          {loading && !data && <TxSkeleton rows={4} />}
          {error && !data ? (
            <div className="empty">
              <p>{errText(error)}</p>
              <Button variant="ghost" icon="refresh" onClick={() => reload()}>{t("common.retry")}</Button>
            </div>
          ) : null}
          {data && data.recent_transactions.length === 0 && (
            <EmptyState icon="activity" title={t("home.noTx")} text={t("home.noTxText")} />
          )}
          {data?.recent_transactions.map((tx) => <TxRow key={tx.transaction_id} tx={tx} />)}
        </div>
      </div>
    </Screen>
  );
}
