/* Transfer, step 1: who gets the money.
   One text box for a name OR a phone number (normal keyboard, letters and digits).
   - typing (300 ms pause): digits search by number, letters search my contacts, favourites and recent
   - empty box: Favourites, Recent and My contacts, each with "View all"
   - "Import from contacts" only where the browser has the Contact Picker (Chrome on Android).
     Only the contacts the user picks are checked, and only SudaPay users are saved. */
import { useCallback, useEffect, useRef, useState } from "react";

import { contactsApi } from "../../api/endpoints";
import type { Contact, ContactsOverview } from "../../api/types";
import { useToast } from "../../components/Feedback";
import { FieldError } from "../../components/Field";
import { Icon } from "../../components/Icon";
import { useI18n } from "../../i18n/I18nProvider";
import { useErrorText } from "../../lib/errors";
import { initials } from "../../lib/format";

type Props = {
  query: string;
  onQuery: (q: string) => void;
  onPick: (phone: string) => void;  // a person was chosen: look up and go to the amount
  onEnter: () => void;              // Enter in the box: use the typed number
  error: string | null;
  busy: boolean;
  autoFocus?: boolean;
};

type PickerContact = { name?: string[]; tel?: string[] };
type ContactsManager = { select: (props: string[], opts: { multiple: boolean }) => Promise<PickerContact[]> };
const contactsManager = (): ContactsManager | null =>
  "contacts" in navigator && "ContactsManager" in window ? (navigator as unknown as { contacts: ContactsManager }).contacts : null;

const SHORT = 3; // rows per section before "View all"

export function RecipientSearch({ query, onQuery, onPick, onEnter, error, busy, autoFocus }: Props) {
  const { t } = useI18n();
  const errText = useErrorText();
  const toast = useToast();
  const [overview, setOverview] = useState<ContactsOverview | null>(null);
  const [results, setResults] = useState<Contact[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [importing, setImporting] = useState(false);
  const asked = useRef(0); // only the newest search may show its answer

  const loadOverview = useCallback(() => {
    contactsApi.overview().then(setOverview).catch(() => setOverview({ favourites: [], contacts: [], recent: [] }));
  }, []);
  useEffect(loadOverview, [loadOverview]);

  // search 300 ms after the last key
  useEffect(() => {
    const q = query.trim();
    const n = ++asked.current;
    if (!q) { setResults(null); setSearching(false); return; }
    setSearching(true);
    const timer = window.setTimeout(() => {
      contactsApi.search(q)
        .then((r) => { if (n === asked.current) setResults(r); })
        .catch(() => { if (n === asked.current) setResults([]); })
        .finally(() => { if (n === asked.current) setSearching(false); });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  // star / unstar: change at once on screen, then tell the server
  const toggleStar = async (c: Contact) => {
    const on = !c.is_favourite;
    const flip = (list: Contact[]) => list.map((x) => (x.user_id === c.user_id ? { ...x, is_favourite: on } : x));
    setResults((r) => (r ? flip(r) : r));
    setOverview((o) => o && {
      favourites: on ? [{ ...c, is_favourite: true }, ...o.favourites] : o.favourites.filter((x) => x.user_id !== c.user_id),
      contacts: flip(o.contacts), recent: flip(o.recent),
    });
    try {
      await (on ? contactsApi.star(c.user_id) : contactsApi.unstar(c.user_id));
    } catch (e) {
      toast(errText(e), "error");
      loadOverview();
    }
  };

  const remove = async (c: Contact) => {
    setOverview((o) => o && { ...o, contacts: o.contacts.filter((x) => x.user_id !== c.user_id) });
    try { await contactsApi.remove(c.user_id); } catch (e) { toast(errText(e), "error"); }
    loadOverview(); // a favourite now shows the SudaPay name instead of my contact name
  };

  const importContacts = async () => {
    const picker = contactsManager();
    if (!picker) return;
    let picked: PickerContact[];
    try {
      picked = await picker.select(["name", "tel"], { multiple: true });
    } catch { return; } // closed without choosing
    if (!picked.length) return;
    setImporting(true);
    try {
      const found = await contactsApi.match(picked.map((p) => ({ name: p.name?.[0] ?? "", phones: (p.tel ?? []).slice(0, 10) })));
      toast(found.length ? t("send.imported", { count: found.length }) : t("send.noneImported"), found.length ? "ok" : "info");
      loadOverview();
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setImporting(false);
    }
  };

  const row = (c: Contact, removable = false) => (
    <div className="tx person" key={c.user_id}>
      <button type="button" className="person-main" onClick={() => onPick(c.phone_local)} disabled={busy}>
        <div className={`av ${c.is_contact ? "g" : "r"}`}>{initials(c.name)}</div>
        <div>
          <div className="who">{c.name}</div>
          <div className="when mono" dir="ltr">{c.phone_masked}</div>
        </div>
      </button>
      <button type="button" className={`icon-btn star ${c.is_favourite ? "on" : ""}`} onClick={() => toggleStar(c)}
              aria-pressed={c.is_favourite} aria-label={c.is_favourite ? t("send.unstar") : t("send.star")}>
        <Icon name="star" size={19} />
      </button>
      {removable && (
        <button type="button" className="icon-btn" onClick={() => remove(c)} aria-label={t("send.remove")}>
          <Icon name="x" size={17} />
        </button>
      )}
    </div>
  );

  const section = (key: string, title: string, list: Contact[], empty: string | null, removable = false) => {
    if (!list.length && !empty) return null;
    const all = open[key] || list.length <= SHORT;
    return (
      <section key={key}>
        <div className="sec-title" style={{ margin: "22px 0 8px" }}>
          <h2>{title}</h2>
          {list.length > SHORT && (
            <button type="button" onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))}>
              {all ? t("send.showLess") : t("send.viewAll")}
            </button>
          )}
        </div>
        {list.length
          ? <div className="list">{(all ? list : list.slice(0, SHORT)).map((c) => row(c, removable))}</div>
          : <p className="small muted">{empty}</p>}
      </section>
    );
  };

  const typing = query.trim().length > 0;
  return (
    <>
      <div className={`field search-field ${error ? "has-error" : ""}`}>
        <label htmlFor="who">{t("send.searchLabel")}</label>
        <div className="search-box">
          <Icon name="search" size={18} />
          <input id="who" type="text" inputMode="text" autoComplete="off" autoCorrect="off" spellCheck={false}
                 enterKeyHint="go" dir="auto" placeholder={t("send.searchPh")} value={query} autoFocus={autoFocus}
                 aria-invalid={!!error} aria-describedby="who-results"
                 onChange={(e) => onQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onEnter()} />
          {searching ? <span className="spin sm" aria-hidden="true" />
            : typing && <button type="button" className="icon-btn" onClick={() => onQuery("")} aria-label={t("common.clear")}><Icon name="x" size={16} /></button>}
        </div>
        <FieldError error={error} />
      </div>

      {contactsManager() && (
        <button type="button" className="chip import-btn" onClick={importContacts} disabled={importing}>
          <Icon name="users" size={16} /> {importing ? t("common.loading") : t("send.import")}
        </button>
      )}

      <div id="who-results" aria-live="polite">
        {typing ? (
          results && (results.length
            ? <div className="list" style={{ marginTop: 12 }}>{results.map((c) => row(c))}</div>
            : !searching && <p className="small muted" style={{ marginTop: 12 }}>{t("send.noResults")}</p>)
        ) : overview && (
          <>
            {section("fav", t("send.favourites"), overview.favourites, t("send.noFavourites"))}
            {section("recent", t("send.recent"), overview.recent, t("send.noRecent"))}
            {section("contacts", t("send.contacts"), overview.contacts, null, true)}
          </>
        )}
      </div>
    </>
  );
}
