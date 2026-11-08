// Screenshots of every logged-in screen in Arabic (RTL check, report pictures).
import { launch } from "./cdp.mjs";

const BASE = process.env.BASE || "http://localhost:5173";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const p = await launch({ port: 9342 });

async function loginAs(phone) {
  const r = await fetch(BASE + "/api/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, password: "Demo1234" }) });
  const { access_token } = await r.json();
  await fetch(BASE + "/api/v1/users/me/language", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + access_token }, body: JSON.stringify({ language: "ar" }) });
  await p.goto(BASE + "/welcome");
  await p.evaluate(`sessionStorage.clear(); localStorage.setItem('sp.lang','ar');
    sessionStorage.setItem('sp.token', ${JSON.stringify(access_token)}); sessionStorage.setItem('sp.lastActive', String(Date.now()));`);
}

const pages = {
  "0911111111": ["/home", "/send", "/receive", "/activity", "/reload", "/bills", "/airtime", "/requests", "/requests/split", "/notifications", "/settings", "/sms?phone=0911111111"],
  "0977777777": ["/agent"],
  "0900000000": ["/admin"],
};
try {
  for (const [phone, list] of Object.entries(pages)) {
    await loginAs(phone);
    for (const path of list) {
      await p.goto(BASE + path);
      await sleep(1200);
      const name = "ar_" + (path.replace(/[/?=]/g, "_").replace(/^_/, "") || "root");
      await p.shot(name);
      console.log("shot", name);
    }
  }
} finally {
  if (p.logs.length) console.log("BROWSER LOGS:\n" + [...new Set(p.logs)].join("\n"));
  await p.close();
}
