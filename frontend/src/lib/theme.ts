/* Light / dark / same as phone. Saved on this device only. */
import { storage } from "./storage";

export type Theme = "light" | "dark" | "system";
const KEY = "sp.theme";

export function getTheme(): Theme {
  const t = storage.get(KEY);
  return t === "light" || t === "dark" ? t : "system";
}

export function applyTheme(theme: Theme = getTheme()) {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

export function setTheme(theme: Theme) {
  if (theme === "system") storage.remove(KEY);
  else storage.set(KEY, theme);
  applyTheme(theme);
}
