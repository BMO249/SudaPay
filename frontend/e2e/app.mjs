// End-to-end: demo customer uses the main screens.
import { launch } from "./cdp.mjs";

const BASE = process.env.BASE || "http://localhost:5173";
const API = BASE + "/api/v1";
const p = await launch({ port: 9335 });
const step = (s) => console.log("•", s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const balanceText = () => p.evaluate("document.querySelector('.asset-amt')?.innerText || ''");

async function apiLogin(phone) {
  const r = await fetch(API + "/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, password: "Demo1234" }) });
  return (await r.json()).access_token;
}

try {
  // the account language is restored at login: make sure it starts in Arabic
  const at = await apiLogin("0911111111");
  await fetch(API + "/users/me/language", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + at }, body: JSON.stringify({ language: "ar" }) });
  step("login (Arabic)");
  await p.goto(BASE + "/welcome");
  await p.evaluate("localStorage.setItem('sp.lang','ar')");
  await p.goto(BASE + "/login");
  await p.fillSelector("input[type=tel]", "0911111111");
  await p.fillSelector("input[type=password]", "Demo1234");
  await p.click("تسجيل الدخول");
  await p.waitPath("/home");
  await p.waitText("آخر المعاملات");
  await sleep(800);
  await p.shot("20_home_ar");
  const before = await balanceText();
  console.log("  balance:", before);

  step("hide / show balance");
  await p.evaluate("document.querySelector('.asset-lbl button').click()");
  await sleep(200);
  if (!(await balanceText()).includes("••••")) throw new Error("balance not hidden");
  await p.evaluate("document.querySelector('.asset-lbl button').click()");

  step("send 150 to Fatima");
  await p.click("تحويل برقم الهاتف");
  await p.waitPath("/send");
  await sleep(500);
  await p.shot("21_send_phone");
  await p.fillSelector("input[type=tel]", "0999999999");
  await p.click("متابعة");
  await p.waitText("لا يوجد حساب SudaPay بهذا الرقم");
  await p.fillSelector("input[type=tel]", "0922222222");
  await p.click("متابعة");
  await p.waitText("تم العثور على المستلم");
  await p.fillSelector("#amount", "150");
  await p.fill("ملاحظة (اختياري)", "ثمن الكتاب").catch(async () => {
    await p.evaluate(`(() => { const el = [...document.querySelectorAll('input')].find(i => i.placeholder.includes('مثلاً')); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'ثمن الكتاب'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  });
  await p.shot("22_send_amount");
  await p.click("مراجعة وتأكيد");
  await p.waitText("أكّد بالرقم السري");
  await p.shot("23_send_pin");
  for (const d of "999990") await p.click(d);
  await p.waitText("الرقم السري غير صحيح");
  for (const d of "246810") await p.click(d);
  await p.waitText("تم التحويل بنجاح", 10000);
  await sleep(400);
  await p.shot("24_send_success");
  await p.click("العودة للرئيسية");
  await p.waitPath("/home");
  await sleep(800);
  console.log("  balance after:", await balanceText());

  step("activity + detail");
  await p.goto(BASE + "/activity");
  await p.waitText("Fatima Osman");
  await sleep(500);
  await p.shot("25_activity");
  await p.evaluate("document.querySelector('a.tx').click()");
  await p.waitText("تفاصيل المعاملة");
  await p.shot("26_tx_detail");

  step("My QR");
  await p.goto(BASE + "/receive");
  await p.waitText("هذا رمزك الخاص");
  await sleep(500);
  await p.shot("27_myqr");
  const at2 = await apiLogin("0911111111");
  const myQr = async () => (await (await fetch(API + "/qr/my", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + at2 }, body: "{}" })).json()).payload;
  if ((await myQr()) !== (await myQr())) throw new Error("My QR changed");
  console.log("  My QR is static");

  step("send 20 to a Malaysia number (+60)");
  await p.goto(BASE + "/send");
  await sleep(500);
  await p.selectValue(".phone-row select", "MY");
  await p.fillSelector("input[type=tel]", "0122222222");
  await p.click("متابعة");
  await p.waitText("Aisha Rahman");
  await p.waitText("+60 12-222 2222");
  await p.fillSelector("#amount", "20");
  await p.click("مراجعة وتأكيد");
  await p.waitText("أكّد بالرقم السري");
  await p.shot("27b_send_malaysia");
  for (const d of "246810") await p.click(d);
  await p.waitText("تم التحويل بنجاح", 10000);
  console.log("  Malaysia transfer OK");

  step("pay a QR made by Fatima (typed code)");
  const ft = await apiLogin("0922222222");
  const qr = await (await fetch(API + "/qr/my", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + ft }, body: JSON.stringify({ amount: "75.50" }) })).json();
  await p.goto(BASE + "/scan");
  await sleep(1200);
  await p.shot("28_scan");
  await p.click("كتابة الرمز");
  await p.fillSelector("input[dir=ltr]", qr.payload);
  await p.click("تحقق من الرمز");
  await p.waitText("رمز QR صالح من SudaPay");
  await p.shot("29_scan_confirm");
  await p.click("مراجعة وتأكيد");
  for (const d of "246810") await p.click(d);
  await p.waitText("تم الدفع بنجاح", 10000);
  console.log("  QR payment OK");

  step("notifications");
  await p.goto(BASE + "/notifications");
  await p.waitText("الإشعارات");
  await sleep(600);
  await p.shot("30_notifications");

  step("settings: English + dark");
  await p.goto(BASE + "/settings");
  await p.click("English");
  await p.waitText("Appearance");
  await p.click("Dark");
  await p.goto(BASE + "/home");
  await p.waitText("Recent transactions");
  await sleep(800);
  await p.shot("31_home_en_dark");
  await p.evaluate("localStorage.removeItem('sp.theme')");

  step("10 minutes without activity -> logged out (also after reload)");
  await p.evaluate("sessionStorage.setItem('sp.lastActive', String(Date.now() - 11 * 60 * 1000))");
  await p.goto(BASE + "/home");
  await p.waitPath("/login");
  await p.waitText("10 minutes without activity");
  await p.shot("32_idle_logout");
  console.log("APP FLOW OK");
} catch (e) {
  console.log("FAILED:", e.message);
  await p.shot("zz_app_failure");
  process.exitCode = 1;
} finally {
  if (p.logs.length) console.log("BROWSER LOGS:\n" + [...new Set(p.logs)].join("\n"));
  await p.close();
}
