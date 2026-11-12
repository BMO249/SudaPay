/* Light / dark / same as phone. Saved on this device only. */
import { storage } from "./storage";

export type Theme = "light" | "dark" | "system";
const KEY = "sp.theme";

export function getTheme(): Theme {
  const t = storage.get(KEY);
  return t === "light" || t === "dark" ? t : "system";
}

const DARK_BAR = "#121214";
const LIGHT_BAR = "#7E1028";

function phoneIsDark(): boolean {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function applyTheme(theme: Theme = getTheme()) {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
  const dark = theme === "dark" || (theme === "system" && phoneIsDark());
  // tell the browser which mode is shown, so Android Chrome does not darken the page again
  root.style.colorScheme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? DARK_BAR : LIGHT_BAR);
}

// "Same as phone": follow the phone when it switches between light and dark
window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
  if (getTheme() === "system") applyTheme("system");
});

export function setTheme(theme: Theme) {
  if (theme === "system") storage.remove(KEY);
  else storage.set(KEY, theme);
  applyTheme(theme);
}
