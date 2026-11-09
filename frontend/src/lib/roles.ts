import type { Role } from "../api/types";

/** First page for each role after login */
export function homeFor(role: Role | undefined): string {
  // the owner has a normal wallet too, and opens the dashboard from Home or Settings
  if (role === "agent") return "/agent";
  return "/home";
}
