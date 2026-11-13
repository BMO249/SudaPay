// End-to-end: Transfer screen search (name / number), star, import from contacts (Contact Picker
// is simulated, like Chrome on Android), remove a contact, send money, Arabic + English, 375 px.
// Needs: backend on :8000 with ALLOW_KYC_SKIP=true, frontend on BASE, seed data (Fatima 0922222222).
import { launch } from "./cdp.mjs";

const BASE = process.env.BASE || "http://localhost:5173";
const API = BASE + "/api/v1";
const step = (s) => console.log("•", s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body, headers = {}) => {
  const r = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(path + ": " + JSON.stringify(j));
  return j;
};
const inboxCode = async (phone, prefix = "") => {
  for (let i = 0; i < 20; i++) {
    const box = await (await fetch(`${API}/sms/inbox?phone=${phone}`)).json();
    const m = box.find((x) => x.body.startsWith(prefix || "SudaPay"));
    if (m) return m.body.match(/([0-9]{6})/)[1];
    await sleep(300);
  }
  throw new Error("no code in the inbox");
};

// a NEW user every run (registered through the API, identity step skipped): everyone else is a stranger
const ME = "09" + String(Math.floor(10000000 + Math.random() * 89999999));
const PASS = "Sara2026x";
const PIN = "482915";
await post("/auth/otp/request", { phone: ME, language: "ar" });
const { registration_token } = await post("/auth/otp/verify", { phone: ME, code: await inboxCode(ME) });
const email = `contacts.${ME}@example.com`;
await post("/auth/email/request", { registration_token, email, language: "ar" });
const { email_token } = await post("/auth/email/verify", { registration_token, email, code: await inboxCode(ME, "[email]") });
const reg = await post("/auth/register", {
  registration_token, email_token, email, full_name: "Contacts Tester", date_of_birth: "1995-02-02", password: PASS,
  nationality: "Sudanese", id_type: "national_id", pin: PIN, language: "ar", kyc_skipped: true,
});
const H = { Authorization: "Bearer " + reg.access_token, "Content-Type": "application/json" };
const [THEM, THEIR_NAME] = ["0922222222", "Fatima Osman"];
const firstName = "Fatima";
const known = new Set();

const p = await launch({ width: 375, height: 812 });
// Chrome on Android has the Contact Picker; here it is simulated with two picked contacts
await p.send("Page.addScriptToEvaluateOnNewDocument", { source: `
  window.__them = "+249 " + ${JSON.stringify(THEM.slice(1))};
  window.ContactsManager = function () {};
  Object.defineProperty(navigator, "contacts", { value: { select: async () => [
    { name: ["Fofa from work"], tel: [window.__them] },
    { name: ["Not on SudaPay"], tel: ["0912000001"] },
  ] } });` });
const rows = () => p.evaluate(`[...document.querySelectorAll(".person .who")].map(e => e.innerText)`);
const typeQuery = async (q) => { await p.fillSelector("#who", q); await sleep(700); };

try {
  step("login");
  await p.goto(BASE + "/login");
  await p.fillSelector("input[type=tel]", ME);
  await p.fillSelector("input[type=password]", PASS);
  await p.click("تسجيل الدخول");
  await p.waitPath("/home");
  await p.goto(BASE + "/send");
  await p.waitText("الاسم أو رقم الهاتف");

  step("the box takes letters (normal keyboard), empty sections show");
  const kind = await p.evaluate(`(() => { const i = document.querySelector("#who"); return i.type + "/" + i.inputMode; })()`);
  if (kind !== "text/text") throw new Error("search box is " + kind);
  await p.waitText("المفضلة");
  await p.waitText("اضغط على النجمة");
  await p.shot("c01_send_empty_ar");

  step("letters find nobody I do not know (no listing of users)");
  await typeQuery(firstName);
  await p.waitText("لم نجد أحداً");
  await typeQuery(THEM.slice(0, 4));
  const part = await rows();
  if (part.some((n) => !known.has(n))) throw new Error("part of a number listed a stranger: " + part);

  step("the full number finds the person");
  await typeQuery(THEM);
  await p.waitText(THEIR_NAME);
  await p.shot("c02_search_number");

  step("star -> Favourites");
  await p.evaluate(`document.querySelector(".person .star").click()`);
  await sleep(500);
  await typeQuery("");
  await p.waitText(THEIR_NAME);
  const fav = await p.evaluate(`document.querySelector(".person .star.on") !== null`);
  if (!fav) throw new Error("favourite star not on");

  step("import from contacts: only the SudaPay user comes back, with my name for her");
  await p.click("استيراد من جهات الاتصال");
  await p.waitText("1 من جهات اتصالك يستخدمون SudaPay");
  await p.waitText("جهات اتصالي");
  await p.waitText("Fofa from work");
  if ((await p.evaluate("document.body.innerText")).includes("Not on SudaPay")) throw new Error("a non-user was shown");
  await p.shot("c03_contacts_ar");

  step("search by the name saved in my phone");
  await typeQuery("fofa");
  if ((await rows())[0] !== "Fofa from work") throw new Error("name search: " + (await rows()));

  step("tap the result -> amount -> PIN -> receipt");
  await p.evaluate(`document.querySelector(".person-main").click()`);
  await p.waitText(THEIR_NAME);
  step("the phone's Back button goes one step back (amount -> recipient), not to Home");
  await p.evaluate("history.back()");
  await sleep(700);
  if ((await p.path()) !== "/send" || !(await p.evaluate("!!document.querySelector('#who')"))) throw new Error("system back left the transfer");
  await p.evaluate(`document.querySelector(".person-main").click()`);
  await p.waitText(THEIR_NAME);
  await p.fillSelector("#amount", "25");
  await p.click("مراجعة وتأكيد");
  await p.waitText("أكّد");
  step("Back on the PIN screen -> amount (the amount is kept)");
  await p.evaluate("history.back()");
  await sleep(700);
  if ((await p.evaluate("document.querySelector('#amount')?.value")) !== "25") throw new Error("amount lost after back");
  await p.click("مراجعة وتأكيد");
  for (const d of PIN) await p.click(d);
  await p.waitText("25.00", 10000);
  await sleep(800);
  await p.shot("c04_receipt");

  step("Recent shows her now; remove the saved contact");
  await p.goto(BASE + "/send");
  await p.waitText("الأخيرة");
  await p.evaluate(`[...document.querySelectorAll("button[aria-label='إزالة جهة الاتصال']")][0].click()`);
  await sleep(600);
  if ((await p.evaluate("document.body.innerText")).includes("Fofa from work")) throw new Error("contact not removed");

  step("English (left to right)");
  await fetch(API + "/users/me/language", { method: "PATCH", headers: H, body: JSON.stringify({ language: "en" }) });
  await p.evaluate("localStorage.setItem('sp.lang','en')");
  await p.goto(BASE + "/send");
  await p.waitText("Name or phone number");
  await p.waitText("Favourites");
  const dir = await p.evaluate("document.documentElement.dir");
  if (dir !== "ltr") throw new Error("dir " + dir);
  await typeQuery(firstName.slice(0, 4));
  await p.waitText(THEIR_NAME);
  await p.shot("c05_search_en");

  step("no page scrolls sideways at 375 px");
  const wide = await p.evaluate("document.documentElement.scrollWidth > window.innerWidth");
  if (wide) throw new Error("horizontal scroll at 375 px");
  console.log("CONTACTS OK");
} catch (e) {
  console.log("FAILED:", e.message);
  await p.shot("zz_contacts_failure");
  process.exitCode = 1;
} finally {
  await fetch(API + "/users/me/language", { method: "PATCH", headers: H, body: JSON.stringify({ language: "ar" }) });
  if (p.logs.length) console.log("BROWSER LOGS:\n" + p.logs.filter((l) => !l.includes("vibrate")).join("\n"));
  await p.close();
}
