// PWA + SMS simulator checks on the production build (vite preview).
import { launch } from "./cdp.mjs";

// Needs the production build: npm run build && npm run preview  (port 4173)
const BASE = process.env.BASE || "http://localhost:4173";
const p = await launch({ port: 9341 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (s) => console.log("•", s);

try {
  step("installability");
  await p.goto(BASE + "/welcome");
  await sleep(2500);
  const inst = await p.send("Page.getInstallabilityErrors");
  console.log("  installability errors:", JSON.stringify(inst.installabilityErrors));
  const manifest = await p.send("Page.getAppManifest");
  console.log("  manifest errors:", JSON.stringify(manifest.errors));

  step("service worker controls the page after reload");
  await p.goto(BASE + "/welcome");
  await sleep(1500);
  const controlled = await p.evaluate("!!navigator.serviceWorker.controller");
  console.log("  controlled:", controlled);
  if (!controlled) throw new Error("service worker not controlling");

  step("offline: app shell still opens");
  await p.send("Network.enable");
  await p.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await p.goto(BASE + "/login");
  await sleep(1500);
  const text = await p.evaluate("document.body.innerText");
  if (!/SudaPay|مرحباً|Welcome/.test(text)) throw new Error("offline shell did not render: " + text.slice(0, 200));
  await p.shot("50_offline");
  console.log("  offline banner:", /غير متصل|offline/.test(text));
  await p.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  step("SMS simulator (logged in as Sara: messages are private)");
  await p.goto(BASE + "/login");
  await p.fillSelector("input[type=tel]", "0933333333");
  await p.fillSelector("input[type=password]", "Demo1234");
  await p.evaluate("document.querySelector('form').requestSubmit()");
  await p.waitPath("/home");
  await p.goto(BASE + "/sms");
  await p.waitText("7000");
  await p.fillSelector(".fp-input input", "BAL 999990");
  await p.evaluate("document.querySelector('.fp-input').requestSubmit()");
  await p.waitText("4", 5000);
  await p.fillSelector(".fp-input input", "SEND 25 0911111111 246810");
  await p.evaluate("document.querySelector('.fp-input').requestSubmit()");
  await p.waitText("25.00", 6000);
  await sleep(500);
  await p.shot("51_sms");
  const pinShown = await p.evaluate("document.querySelector('.fp-screen').innerText.includes('246810')");
  if (pinShown) throw new Error("PIN is visible in the simulator inbox!");

  step("speed: dashboard < 3 s (NFR5), transfer < 5 s (NFR6)");
  await p.evaluate("sessionStorage.clear()");
  await p.goto(BASE + "/login");
  await p.fillSelector("input[type=tel]", "0911111111");
  await p.fillSelector("input[type=password]", "Demo1234");
  await p.evaluate("document.querySelector('form').requestSubmit()");
  await p.waitPath("/home");
  const t0 = Date.now();
  await p.goto(BASE + "/home"); // full page load: HTML, JS, login check, wallet data
  for (let i = 0; i < 100; i++) {
    if (await p.evaluate("document.querySelectorAll('a.tx').length > 0")) break;
    await sleep(50);
  }
  const dashMs = Date.now() - t0 - 900; // goto() itself waits 900 ms
  console.log(`  dashboard ready in ~${Math.max(dashMs, 0)} ms (after navigation)`);
  const nav = await p.evaluate("JSON.stringify(performance.getEntriesByType('navigation')[0]?.toJSON?.() ?? {})");
  const n = JSON.parse(nav);
  console.log(`  browser: DOMContentLoaded ${Math.round(n.domContentLoadedEventEnd)} ms, load ${Math.round(n.loadEventEnd)} ms`);
  if (dashMs > 3000) throw new Error("dashboard slower than 3 s");

  const login = await (await fetch(BASE + "/api/v1/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: "0911111111", password: "Demo1234" }) })).json();
  const s0 = Date.now();
  const tx = await (await fetch(BASE + "/api/v1/transfers/phone", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + login.access_token }, body: JSON.stringify({ phone: "0922222222", amount: "1.00", pin: "246810" }) })).json();
  const sendMs = Date.now() - s0;
  console.log(`  transfer done in ${sendMs} ms (${tx.reference})`);
  if (!tx.reference || sendMs > 5000) throw new Error("transfer failed or slower than 5 s");
  console.log("PWA + SMS OK");
} catch (e) {
  console.log("FAILED:", e.message);
  await p.shot("zz_pwa_failure");
  process.exitCode = 1;
} finally {
  if (p.logs.length) console.log("BROWSER LOGS:\n" + [...new Set(p.logs)].join("\n"));
  await p.close();
}
