// End-to-end: full registration in Arabic + login in English, with screenshots.
// Needs: backend on :8000, frontend on BASE (default http://localhost:5173), seed data.
import { fileURLToPath } from "node:url";

import { launch } from "./cdp.mjs";

const BASE = process.env.BASE || "http://localhost:5173";
// any picture works as the ID photo and selfie (identity check is simulated)
const IMG = process.env.IMG || fileURLToPath(new URL("../public/icons/icon-512.png", import.meta.url));
// PHONE=+60... tests a Malaysian number; by default a random Sudan number
const phone = process.env.PHONE || "09" + String(Math.floor(10000000 + Math.random() * 89999999));
const p = await launch();
const step = (s) => console.log("•", s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// a number typed with its country code (+60 12-345 6789) picks Malaysia by itself
const typePhone = async () => {
  await p.fillSelector("input[type=tel]", phone.startsWith("+60") ? "+60 " + phone.slice(3, 5) + "-" + phone.slice(5) : phone);
};

try {
  await p.goto(BASE + "/welcome");
  await p.waitText("مرحباً بك في SudaPay");
  await p.shot("01_welcome");
  await p.click("ابدأ الآن");
  await p.waitPath("/language");
  await p.shot("02_language");
  await p.click("العربية");
  await p.waitPath("/privacy");
  await p.shot("03_privacy");
  await p.click("أوافق، متابعة");
  await p.waitPath("/register/phone");

  step("phone " + phone);
  await typePhone();
  await p.shot("04_phone");
  await p.click("إرسال الرمز");
  await p.waitPath("/register/otp");
  await p.shot("05_otp");

  step("read OTP from the SMS simulator");
  const inbox = await (await fetch(`${BASE}/api/v1/sms/inbox?phone=${encodeURIComponent(phone)}`)).json();
  const code = inbox[0].body.match(/\b(\d{6})\b/)[1];
  // a wrong code first
  await p.fillSelector(".otp-row input", code === "000000" ? "111111" : "000000");
  await p.waitText("الرمز غير صحيح");
  await p.shot("05b_otp_wrong");
  await p.fillSelector(".otp-row input", code);
  await p.waitPath("/register/personal");

  step("personal info (first with errors)");
  await p.click("متابعة");
  await p.waitText("هذا الحقل مطلوب");
  await p.fill("الاسم الكامل", "سارة محمد أحمد");
  await p.fill("البريد الإلكتروني", `sara.${phone}@example.com`);
  await p.fill("تاريخ الميلاد", "2012-01-01");
  await p.fill("كلمة المرور", "abc");
  await p.waitText("يجب أن يكون عمرك 18 سنة");
  await p.shot("06_personal_errors");
  await p.fill("تاريخ الميلاد", "1997-03-14");
  await p.fill("كلمة المرور", "Sara2026x");
  await p.fill("تأكيد كلمة المرور", "Sara2026x");
  await p.shot("06b_personal");
  await p.click("متابعة");
  await p.waitPath("/register/email");

  step("email code (no email service locally: the code is in SudaPay messages)");
  await p.waitText("تأكيد البريد الإلكتروني");
  let mail = null;
  for (let i = 0; i < 20 && !mail; i++) {
    const box = await (await fetch(`${BASE}/api/v1/sms/inbox?phone=${encodeURIComponent(phone)}`)).json();
    mail = box.find((m) => m.body.startsWith("[email]"));
    if (!mail) await sleep(300);
  }
  await p.shot("06c_email_code");
  await p.fillSelector(".otp-row input", mail.body.match(/([0-9]{6})/)[1]);
  await p.waitPath("/register/identity");

  step("identity");
  await p.click("بطاقة الهوية الوطنية");
  await p.shot("07_identity");
  await p.click("متابعة");
  await p.waitPath("/register/id-photo");

  if (process.env.KYC === "skip") {
    step("ID photo and selfie: Skip for now (needs ALLOW_KYC_SKIP=true on the server)");
    await p.click("تخطي الآن");
    await p.waitPath("/register/selfie");
    await p.shot("09_selfie_skip");
    await p.click("تخطي الآن");
    await p.waitPath("/register/pin");
  } else {
  step("ID photos");
  await p.shot("08_idphoto_empty");
  const n = await p.setFiles("input[type=file]", [IMG]);
  if (n !== 2) throw new Error("expected 2 file inputs for national ID, got " + n);
  await p.shot("08b_idphoto");
  await p.click("متابعة");
  await p.waitPath("/register/selfie");
  await p.setFiles("input[type=file]", [IMG]);
  await p.shot("09_selfie");
  await p.click("متابعة");
  await p.waitPath("/register/verifying");
  await new Promise((r) => setTimeout(r, 1300));
  await p.shot("10_verifying");
  await p.waitPath("/register/verified");
  await p.shot("11_verified");
  await p.click("تعيين الرقم السري");
  await p.waitPath("/register/pin");
  }

  step("PIN: weak, mismatch, then good");
  for (const d of "123456") await p.click(d);
  await p.waitText("سهل التخمين");
  for (const d of "482915") await p.click(d);
  await p.waitText("أكّد الرقم السري");
  await p.shot("12_pin_confirm");
  for (const d of "482916") await p.click(d);
  await p.waitText("غير متطابقين");
  for (const d of "482915") await p.click(d);
  for (const d of "482915") await p.click(d);
  await p.waitPath("/register/done", 10000);
  await p.waitText("10,000.00");
  await p.shot("13_wallet_ready");
  await p.click("الذهاب إلى محفظتي");
  await p.waitPath("/home");
  console.log("REGISTRATION OK");

  step("session survives reload");
  await p.goto(BASE + "/home");
  await p.waitPath("/home");

  step("language switch to English on login page (new tab state)");
  await p.evaluate("sessionStorage.clear(); localStorage.setItem('sp.lang','en')");
  await p.goto(BASE + "/login");
  await p.waitText("Welcome back");
  await typePhone();
  await p.fillSelector("input[type=password]", "WrongPass1");
  await p.click("Log in");
  await p.waitText("4 tries left");
  await p.shot("14_login_wrong");
  await p.selectValue(".cc select", "SD");
  await p.fillSelector("input[type=tel]", "0911111111");
  await p.fillSelector("input[type=password]", "Demo1234");
  await p.click("Log in");
  await p.waitPath("/home");
  console.log("LOGIN OK");
} catch (e) {
  console.log("FAILED:", e.message);
  await p.shot("zz_failure");
  process.exitCode = 1;
} finally {
  if (p.logs.length) console.log("BROWSER LOGS:\n" + p.logs.join("\n"));
  await p.close();
}
