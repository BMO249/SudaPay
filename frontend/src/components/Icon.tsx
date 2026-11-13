/* Line icons (stroke only, no emojis). The first group is copied from the prototype. */
import type { ReactNode } from "react";

const P = (d: string) => <path d={d} />;

const ICONS = {
  // from docs/reference/sudapay_screens.html
  home: P("M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"),
  send: P("M22 2L11 13M22 2l-7 20-4-9-9-4z"),
  scan: P("M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16"),
  qr: P("M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h-3zM17 17h3v3h-3z"),
  transfer: P("M7 7l-4 4 4 4M3 11h13M17 17l4-4-4-4M21 13H8"),
  activity: P("M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"),
  bell: P("M18 16v-5a6 6 0 1 0-12 0v5l-2 2h16zM10 20a2 2 0 0 0 4 0"),
  eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeoff: P("M2 12s3.5-6 10-6c2 0 3.7.55 5.2 1.3M22 12s-3.5 6-10 6c-2 0-3.7-.55-5.2-1.3M4 4l16 16"),
  camera: <><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.4" /></>,
  selfie: <><path d="M4 7V6a2 2 0 0 1 2-2h1M17 4h1a2 2 0 0 1 2 2v1M20 17v1a2 2 0 0 1-2 2h-1M7 20H6a2 2 0 0 1-2-2v-1" /><circle cx="12" cy="10" r="3" /><path d="M7.5 17.5c1-2.2 2.7-3 4.5-3s3.5.8 4.5 3" /></>,
  lock: <><rect x="5.5" y="11" width="13" height="9" rx="1.5" /><path d="M9 11V8a3 3 0 0 1 6 0v3" /></>,
  check: P("M4 12.5l5 5L20 6.5"),
  download: P("M12 3v12M7 10l5 5 5-5M4 21h16"),
  share: P("M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 15V3M8 7l4-4 4 4"),
  idcard: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.2" cy="11" r="2" /><path d="M13.5 9.5h5M13.5 13h5M5.3 16.2c.7-1.4 1.8-1.9 2.9-1.9s2.2.5 2.9 1.9" /></>,
  passport: <><rect x="5" y="3" width="14" height="18" rx="2" /><circle cx="12" cy="10" r="3" /><path d="M9 16.5h6" /></>,
  store: P("M4 4h16l1 4.5a3 3 0 0 1-3 3.5 3 3 0 0 1-3-3 3 3 0 0 1-6 0 3 3 0 0 1-3 3 3 3 0 0 1-3-3.5zM5.5 12v8h13v-8"),
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 21c1.4-3.8 4.3-5.3 7.5-5.3s6.1 1.5 7.5 5.3" /></>,
  chevr: P("M9 5l7 7-7 7"),
  arrl: P("M19 12H5M11 6l-6 6 6 6"),
  // extra icons for the full app
  plus: P("M12 5v14M5 12h14"),
  x: P("M6 6l12 12M18 6L6 18"),
  wallet: <><path d="M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12v3" /><path d="M16 13.5h1.5" /></>,
  cash: <><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" /></>,
  bolt: P("M13 2L4.5 13.5H12L11 22l8.5-11.5H12z"),
  drop: P("M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z"),
  wifi: P("M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0M12 19.5h.01"),
  tv: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M8 21h8M8.5 2.5L12 6l3.5-3.5" /></>,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2" /><path d="M11 18.5h2" /></>,
  receipt: P("M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"),
  request: P("M12 21V9M7 14l5-5 5 5M4 4h16"),
  split: P("M6 3v6a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3M12 15v6"),
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.3 3.5-4.8 6.5-4.8s5.5 1.5 6.5 4.8" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 15.6c1.6.7 2.6 2 3 4.4" /></>,
  sms: <><path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4V6a1 1 0 0 1 1-1z" /><path d="M8 10h8M8 13h5" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" /></>,
  logout: P("M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"),
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  moon: P("M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"),
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5h.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5h.01" /></>,
  shield: P("M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"),
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  refresh: P("M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4"),
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  chart: P("M4 20V10M10 20V4M16 20v-7M22 20H2"),
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12M12 8S10.5 3.5 8 4.5 9 8 12 8zM12 8s1.5-4.5 4-3.5S15 8 12 8z" /></>,
  filter: P("M3 5h18l-7 8.5V19l-4 2v-7.5z"),
  key: <><circle cx="8" cy="15" r="4" /><path d="M10.8 12.2L20 3M16 7l3 3M14 9l2 2" /></>,
  snow: P("M12 2v20M4.5 6.5l15 11M19.5 6.5l-15 11M9 4l3 2 3-2M9 20l3-2 3 2"),
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  star: P("M12 3.2l2.7 5.5 6 .9-4.35 4.2 1 6-5.35-2.8-5.35 2.8 1-6L3.3 9.6l6-.9z"),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

type Props = { name: IconName; className?: string; size?: number; label?: string };

export function Icon({ name, className, size, label }: Props) {
  return (
    <svg
      className={"ic" + (className ? " " + className : "")}
      viewBox="0 0 24 24"
      style={size ? { width: size, height: size } : undefined}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      {ICONS[name]}
    </svg>
  );
}
