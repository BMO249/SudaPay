// End-to-end: reload, bills, airtime, requests, split, agent, admin.
import { launch } from "./cdp.mjs";

const BASE = process.env.BASE || "http://localhost:5173";
const API = BASE + "/api/v1";
const p = await launch({ port: 9337 });
const step = (s) => console.log("•", s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pin = async (code = "246810") => { for (const d of code) await p.click(d); };

async function api(path, token, body, method) {
  const r = await fetch(API + path, {
    method: method || (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r.json();
}
const tokenOf = async (phone) => (await api("/auth/login", null, { phone, password: "Demo1234" })).access_token;

async function loginAs(phone) {
  await p.goto(BASE + "/welcome");
  await p.evaluate("sessionStorage.clear(); localStorage.setItem('sp.lang','en')");
  const tk = await tokenOf(phone);
  await api("/users/me/language", tk, { language: "en" }, "PATCH");
  await p.goto(BASE + "/login");
  await p.fillSelector("input[type=tel]", phone);
  await p.fillSelector("input[type=password]", "Demo1234");
  await p.click("Log in");
  await sleep(1200);
}

try {
  // make sure Fatima has a pending request to Ahmed
  const ft = await tokenOf("0922222222");
  await api("/requests", ft, { phone: "0911111111", amount: "120", note: "Coffee" });
  // a fresh voucher from the agent (each voucher works once, so every run needs a new one)
  const gt = await tokenOf("0977777777");
  const voucher = await api("/agent/vouchers", gt, { amount: "1000", pin: "246810" });
  if (!voucher.serial_code) throw new Error("agent could not issue a voucher: " + JSON.stringify(voucher));

  step("customer: Cash Reload");
  await loginAs("0911111111");
  await p.waitPath("/home");
  await p.goto(BASE + "/reload");
  await p.waitText("Cash Reload");
  await p.fillSelector("#voucher", "1234567812345678");
  await p.click("Add to my wallet");
  await p.waitText("not valid");
  await p.fillSelector("#voucher", voucher.serial_code);
  await p.shot("40_reload");
  await p.click("Add to my wallet");
  await p.waitText("Money added", 10000);
  await p.shot("41_reload_done");

  step("electricity bill");
  await p.goto(BASE + "/bills");
  await p.waitText("Electricity (Prepaid)");
  await p.shot("42_bills");
  await p.click("Electricity (Prepaid)");
  await p.fill("Meter number", "123");
  await p.fillSelector("#amount", "300");
  await p.click("Review & confirm");
  await p.waitText("Enter a valid");
  await p.fill("Meter number", "04123456789");
  await p.click("Review & confirm");
  await pin();
  await p.waitText("Your electricity token", 10000);
  await sleep(300);
  await p.shot("43_bill_token");

  step("airtime");
  await p.goto(BASE + "/airtime");
  await p.waitText("Mobile operator");
  await p.click("Zain");
  await p.click("500");
  await p.shot("44_airtime");
  await p.click("Buy airtime");
  await pin();
  await p.waitText("Payment successful", 10000);

  step("pay Fatima's request");
  await p.goto(BASE + "/requests");
  await p.waitText("Coffee");
  await p.shot("45_requests");
  await p.click("Pay");
  await pin();
  await p.waitText("Payment successful", 10000);

  step("new request + split bill");
  // earlier test runs leave open requests (max 20): cancel them first
  const ahmedTk = await tokenOf("0911111111");
  for (const r of await api("/requests?box=outgoing&status=pending", ahmedTk)) await api(`/requests/${r.request_id}/cancel`, ahmedTk, {});
  await p.goto(BASE + "/requests");
  await p.click("Request money");
  await p.evaluate(`(() => { const el = document.querySelector('.sheet input[type=tel]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'0933333333'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await p.fillSelector(".sheet #amount", "250");
  await p.click("Send request");
  await p.waitText("Request sent");
  await p.goto(BASE + "/requests/split");
  await p.fillSelector("#amount", "900");
  await p.fillSelector("input[type=tel]", "0922222222");
  await p.click("Add");
  await p.fillSelector("input[type=tel]", "0944444444");
  await p.click("Add");
  await p.waitText("Each person pays 300.00 SDG");
  await p.shot("46_split");
  await p.click("Send 2 request(s)");
  await p.waitPath("/requests");
  await p.waitText("I asked");
  await sleep(500);
  await p.shot("47_requests_out");

  step("agent issues a voucher");
  await loginAs("0977777777");
  await p.waitPath("/agent");
  await p.waitText("Agent balance");
  await p.click("Issue a voucher");
  await p.fillSelector("#amount", "750");
  await p.click("Continue");
  await pin();
  await p.waitText("Voucher ready", 10000);
  await sleep(300);
  await p.shot("48_agent_voucher");
  const serial = await p.evaluate("document.querySelector('.voucher-code').innerText.replace(/-/g,'')");
  console.log("  voucher", serial);

  step("Sara redeems the new voucher (API)");
  const st = await tokenOf("0933333333");
  const red = await api("/reload/redeem", st, { serial });
  if (red.amount !== "750.00") throw new Error("redeem failed " + JSON.stringify(red));

  step("admin freezes and unfreezes Mohammed");
  await loginAs("0900000000");
  await p.waitPath("/home");            // the owner has a wallet too
  await p.click("Owner dashboard");
  await p.waitPath("/admin");
  await p.waitText("Customer money");
  await sleep(800);
  await p.shot("49_admin");
  await p.fillSelector("input.input", "0944444444");
  await p.click("Search name, phone or email");
  await p.waitText("Mohammed Idris");
  await p.click("Freeze");
  await p.waitText("Wallet frozen");
  const mt = await tokenOf("0944444444");
  const blocked = await api("/transfers/phone", mt, { phone: "0911111111", amount: "1", pin: "246810" });
  if (blocked.error?.code !== "WALLET_FROZEN") throw new Error("freeze did not block: " + JSON.stringify(blocked));
  await p.click("Unfreeze");
  await p.waitText("Wallet active again");

  step("settings: change PIN and change it back");
  await p.goto(BASE + "/settings");
  for (const [from, to] of [["246810", "135790"], ["135790", "246810"]]) {
    await p.click("Change PIN");
    await p.fill("Current PIN", from);
    await p.fill("New PIN", to);
    await p.fill("Confirm your PIN", to);
    await p.click("Save");
    await p.waitText("Your PIN was changed");
    await sleep(600);
  }

  step("forgot PIN: password + code, then a new PIN (set back to 246810)");
  await p.click("Change PIN");
  await p.click("Forgot your PIN?");
  await p.fill("Current password", "Demo1234");
  await p.click("Send code");
  await p.waitText("It works for 10 minutes");
  const adminTk = await tokenOf("0900000000");
  const pinBox = await (await fetch(API + "/sms/inbox?phone=0900000000", { headers: { Authorization: "Bearer " + adminTk } })).json();
  const pinCode = pinBox[0].body.match(/([0-9]{6})/)[1];
  await p.fill("Code (6 digits)", pinCode);
  await p.fill("New PIN", "246810");
  await p.fill("Confirm your PIN", "246810");
  await p.shot("55_forgot_pin");
  await p.click("Save");
  await p.waitText("Your PIN was changed");
  await sleep(600);

  step("forgot password (code by SMS + PIN)");
  await p.evaluate("sessionStorage.clear()");
  await p.goto(BASE + "/login");
  await p.click("Forgot your password?");
  await p.waitPath("/forgot");
  await p.fillSelector("input[type=tel]", "0944444444");
  await p.click("Send code");
  await p.waitText("Enter the code");
  // not logged in: the messages of a registered number show only fresh codes
  const box = await (await fetch(API + "/sms/inbox?phone=0944444444")).json();
  if (box.some((m) => /balance|sent|received/i.test(m.body))) throw new Error("private SMS visible to a guest");
  const code = box[0].body.match(/([0-9]{6})/)[1];
  await p.fillSelector(".otp-row input", code);
  await p.waitText("New password");
  await p.shot("52_forgot_new");
  await p.fill("Your PIN (6 digits)", "246810");
  await p.fill("New password", "Demo1234");
  await p.fill("Confirm password", "Demo1234");
  await p.click("Save new password");
  await p.waitPath("/login");
  await p.waitText("Password changed");

  step("pay at shop: Ahmed shows a code, Al-Amal Market collects 40");
  await loginAs("0911111111");
  await p.goto(BASE + "/pay-shop");
  await p.waitText("Enter your PIN");
  for (const d of "246810") await p.click(d);
  await p.waitText("Show this code to the cashier");
  await sleep(500);
  await p.shot("53_pay_at_shop");
  const ahmedTk2 = await tokenOf("0911111111");
  const shopCode = (await api("/qr/paycode", ahmedTk2, { pin: "246810" })).payload; // a second code (the screen's code is now replaced)
  await loginAs("0955555555");
  await p.click("Collect payment");
  await p.waitPath("/collect");
  await p.fillSelector("#amount", "40");
  await p.click("Scan the customer's code");
  await p.waitText("Collect 40.00 SDG");
  await p.click("Type the code");
  await p.fillSelector("input[dir=ltr]", shopCode);
  await p.click("Check code");
  await p.waitPath("/tx/", 10000).catch(() => {});
  await p.waitText("Ahmed Hassan", 10000);
  await p.shot("54_collect_done");
  const reuse = await api("/qr/collect", await tokenOf("0955555555"), { payload: shopCode, amount: "40", client_ref: "e2e-reuse-" + Date.now() });
  if (reuse.error?.code !== "QR_EXPIRED") throw new Error("a pay code worked twice: " + JSON.stringify(reuse));
  console.log("SERVICES OK");
} catch (e) {
  console.log("FAILED:", e.message);
  await p.shot("zz_services_failure");
  process.exitCode = 1;
} finally {
  if (p.logs.length) console.log("BROWSER LOGS:\n" + [...new Set(p.logs)].join("\n"));
  await p.close();
}
