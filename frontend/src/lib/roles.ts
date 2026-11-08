import type { Role } from "../api/types";

/** First page for each role after login */
export function homeFor(role: Role | undefined): string {
  if (role === "admin") return "/admin";
  if (role === "agent") return "/agent";
  return "/home";
}
