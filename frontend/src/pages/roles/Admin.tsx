/* Owner dashboard: business numbers, user search, freeze / unfreeze, latest transactions. */
import { useState } from "react";
import { Link } from "react-router";

import { adminApi } from "../../api/endpoints";
import type { AdminUser } from "../../api/types";
import { useAuth } from "../../auth/AuthProvider";
import { Button } from "../../components/Button";
import { PageLoading, useToast } from "../../components/Feedback";
import { Icon } from "../../components/Icon";
import { Screen } from "../../components/Screen";
import { TxAvatar } from "../../components/TxRow";
import { useI18n } from "../../i18n/I18nProvider";
import type { TKey } from "../../i18n/en";
import { useErrorText } from "../../lib/errors";
import { money, prettyPhone, shortDate } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";

export default function Admin() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const errText = useErrorText();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const { data: s, reload: reloadStats } = useLoad(() => adminApi.stats(), [], 15_000);
  const { data: users, loading, reload: reloadUsers, setData: setUsers } = useLoad(() => adminApi.users(query || undefined), [query]);
  const { data: txs } = useLoad(() => adminApi.transactions(), [], 15_000);

  const toggle = async (u: AdminUser) => {
    try {
      if (u.wallet_active) await adminApi.freeze(u.user_id); else await adminApi.unfreeze(u.user_id);
      setUsers((list) => list && list.map((x) => (x.user_id === u.user_id ? { ...x, wallet_active: !u.wallet_active } : x)));
      toast(u.wallet_active ? t("admin.frozenOk") : t("admin.unfrozenOk"), "ok");
      reloadStats(true);
    } catch (e) {
      toast(errText(e), "error");
      reloadUsers(true);
    }
  };

  // customer <-> agent, and merchant on/off for customers
  const changeRole = async (u: AdminUser, role: "customer" | "agent", isMerchant: boolean) => {
    try {
      await adminApi.setRole(u.user_id, role, isMerchant);
      setUsers((list) => list && list.map((x) => (x.user_id === u.user_id ? { ...x, role, is_merchant: isMerchant } : x)));
      toast(t("admin.roleOk"), "ok");
      reloadStats(true);
    } catch (e) {
      toast(errText(e), "error");
    }
  };

  const stat = (label: TKey, value: string | number, tone = "") => (
    <div className={`stat ${tone}`}><span>{t(label)}</span><b className="mono">{value}</b></div>
  );

  return (
    <Screen>
      <header className="hero">
        <div className="dash-top">
          <div>
            <div className="dash-hello">{t("admin.title")}</div>
            <div className="dash-name">{user?.full_name}</div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Link to="/home" className="icon-btn" aria-label={t("admin.myWallet")}><Icon name="wallet" /></Link>
            <Link to="/settings" className="icon-btn" aria-label={t("settings.title")}><Icon name="settings" /></Link>
          </div>
        </div>
        <div className="asset-lbl">{t("admin.revenue")}</div>
        <div className="asset-amt">{s ? <><small>{t("common.sdg")}</small> {money(s.revenue_balance)}</> : "…"}</div>
      </header>

      <div className="pad-x">
        {!s && <PageLoading />}
        {s && (
          <>
            <div className="stats three">
              {stat("admin.users", s.users)}
              {stat("admin.merchants", s.merchants)}
              {stat("admin.agents", s.agents)}
            </div>
            <div className="stats">
              {stat("admin.money", money(s.customer_money))}
              {stat("admin.float", money(s.agent_float))}
              {stat("admin.fees", money(s.fees_total), "g")}
              {stat("admin.frozen", s.frozen_wallets, s.frozen_wallets ? "r" : "")}
            </div>
            <div className="sec-title" style={{ margin: "20px 0 8px" }}><h2>{t("admin.today")}</h2></div>
            <div className="stats">
              {stat("admin.txToday", s.transactions_today)}
              {stat("admin.volume", money(s.volume_today))}
            </div>
            {Object.keys(s.by_type_today).length > 0 && (
              <div className="chips" style={{ justifyContent: "flex-start", marginTop: 10 }}>
                {Object.entries(s.by_type_today).map(([k, n]) => (
                  <span key={k} className="chip" style={{ fontFamily: "var(--font)" }}>{t(`tx.${k}` as TKey)}: {n}</span>
                ))}
              </div>
            )}
          </>
        )}

        <div className="sec-title" style={{ margin: "24px 0 8px" }}><h2>{t("admin.users")}</h2></div>
        <form onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); }} style={{ display: "flex", gap: 8 }}>
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("admin.search")} aria-label={t("admin.search")} />
          <Button type="submit" variant="green" icon="search" style={{ width: "auto", marginTop: 0 }}><span className="sr-only">{t("admin.search")}</span></Button>
        </form>
        <div className="list" style={{ marginTop: 10 }}>
          {loading && <PageLoading />}
          {users?.map((u) => (
            <div key={u.user_id} className="tx" style={{ cursor: "default" }}>
              <div className={`av ${u.wallet_active ? "g" : "r"}`}><Icon name={u.wallet_active ? "user" : "snow"} /></div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="who ellipsis">{u.full_name}</div>
                <div className="when"><span className="mono">{prettyPhone(u.phone_local)}</span> · {t(`admin.role.${u.role}` as TKey)}{u.is_merchant ? " · " + t("send.merchant") : ""}</div>
                <div className="when mono">{money(u.balance)} {t("common.sdg")}</div>
              </div>
              {u.role !== "admin" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "stretch" }}>
                  <button type="button" className={`chip ${u.wallet_active ? "" : "on"}`} onClick={() => toggle(u)} style={{ fontFamily: "var(--font)" }}>
                    {u.wallet_active ? t("admin.freeze") : t("admin.unfreeze")}
                  </button>
                  <button type="button" className="chip" style={{ fontFamily: "var(--font)" }}
                          onClick={() => changeRole(u, u.role === "agent" ? "customer" : "agent", false)}>
                    {u.role === "agent" ? t("admin.makeCustomer") : t("admin.makeAgent")}
                  </button>
                  {u.role === "customer" && (
                    <button type="button" className={`chip ${u.is_merchant ? "on" : ""}`} style={{ fontFamily: "var(--font)" }}
                            onClick={() => changeRole(u, "customer", !u.is_merchant)} aria-pressed={u.is_merchant}>
                      {t("send.merchant")}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="sec-title" style={{ margin: "24px 0 8px" }}><h2>{t("admin.latest")}</h2></div>
        <div className="list">
          {txs?.map((tx) => (
            <div key={tx.transaction_id} className="tx" style={{ cursor: "default" }}>
              <TxAvatar tx={{ ...tx, direction: "out" }} />
              <div style={{ minWidth: 0 }}>
                <div className="who ellipsis">{tx.counterpart_name}</div>
                <div className="when">{shortDate(tx.created_at, lang, { today: t("common.today"), yesterday: t("common.yesterday") })} · {t(`tx.${tx.type}`)}</div>
              </div>
              <div className="val mono" style={{ marginInlineStart: "auto" }}>{money(tx.amount)}</div>
            </div>
          ))}
        </div>
      </div>
    </Screen>
  );
}
