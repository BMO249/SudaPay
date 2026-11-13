// End-to-end: registration "Back" goes exactly ONE step back and nothing typed is lost;
// codes are read in the SudaPay messages sheet without leaving the step; a page reload
// in the middle only asks for the password again.
// Needs: backend on :8000 with ALLOW_KYC_SKIP=true (the default), frontend on BASE.
import { launch } from "./cdp.mjs";

const BASE = process.env.BASE || "http://localhost:5173";
const phone = "09" + String(Math.floor(10000000 + Math.random() * 89999999));
const p = await launch();
const step = (s) => console.log("•", s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const back = async () => { await sleep(600); await p.click("رجوع"); }; // wait for the new screen to be drawn
const value = (label) => p.evaluate(`(() => { const l = [...document.querySelectorAll("label")].find(x => x.innerText.trim() === ${JSON.stringify(label)}); const i = l && (document.getElementById(l.htmlFor) || l.querySelector("input")); return i ? i.value : null; })()`);
const takeCodeFromSheet = async () => {
  await p.click("فتح الرسائل");
  await p.waitText("رسائل SudaPay");
  for (let i = 0; i < 30 && !(await p.evaluate(`!!document.querySelector(".inbox-msg .chip.on")`)); i++) await sleep(300);
  await p.evaluate(`document.querySelector(".inbox-msg .chip.on").click()`); // newest code: "Use"
};

try {
  await p.goto(BASE + "/register/phone");
  await p.fillSelector("input[type=tel]", phone);
  await p.click("إرسال الرمز");
  await p.waitPath("/register/otp");

  step("SMS code from the messages sheet (the page is not left)");
  await takeCodeFromSheet();
  await p.waitPath("/register/personal");

  step("Back from details -> the SMS step says 'confirmed' (no new code needed)");
  await back();
  await p.waitPath("/register/otp");
  await p.waitText("تم تأكيد رقم هاتفك");
  await p.click("متابعة");
  await p.waitPath("/register/personal");

  step("details -> email step, code from the sheet");
  await p.fill("الاسم الكامل", "منى عثمان علي");
  await p.fill("البريد الإلكتروني", `back.${phone}@example.com`);
  await p.fill("تاريخ الميلاد", "1996-06-06");
  await p.fill("كلمة المرور", "Mona2026x");
  await p.fill("تأكيد كلمة المرور", "Mona2026x");
  await p.click("متابعة");
  await p.waitPath("/register/email");
  await p.shot("b01_email_step");
  await takeCodeFromSheet();
  await p.waitPath("/register/identity");

  step("Back from identity -> email step (one step), confirmed");
  await back();
  await p.waitPath("/register/email");
  await p.waitText("تم تأكيد بريدك الإلكتروني");
  await p.shot("b02_email_confirmed");

  step("Back again -> details, everything still filled in (also the password)");
  await back();
  await p.waitPath("/register/personal");
  if ((await value("الاسم الكامل")) !== "منى عثمان علي") throw new Error("name lost");
  if ((await value("كلمة المرور")) !== "Mona2026x") throw new Error("password lost");
  await p.click("متابعة");
  await p.waitPath("/register/email");
  await p.waitText("تم تأكيد بريدك الإلكتروني");
  await p.click("متابعة");
  await p.waitPath("/register/identity");

  step("identity -> skip photo and selfie -> PIN; Back from PIN -> selfie");
  await p.click("بطاقة الهوية الوطنية");
  await p.click("متابعة");
  await p.waitPath("/register/id-photo");
  await back();
  await p.waitPath("/register/identity");
  await p.click("متابعة");
  await p.waitPath("/register/id-photo");
  await p.click("تخطي الآن");
  await p.waitPath("/register/selfie");
  await back();
  await p.waitPath("/register/id-photo");
  await p.click("تخطي الآن");
  await p.click("تخطي الآن");
  await p.waitPath("/register/pin");
  await back();
  await p.waitPath("/register/selfie");
  await p.click("تخطي الآن");
  await p.waitPath("/register/pin");

  step("PIN confirm screen: Back -> type the first PIN again");
  for (const d of "482915") await p.click(d);
  await p.waitText("أكّد الرقم السري");
  await back();
  await p.waitText("أنشئ رقماً سرياً من 6 أرقام");
  await p.waitPath("/register/pin");

  step("page reload in the middle: only the password is asked again");
  await p.goto(BASE + "/register/pin");
  await p.waitPath("/register/personal");
  await p.waitText("لحمايتك لا نحفظ كلمة المرور");
  if ((await value("الاسم الكامل")) !== "منى عثمان علي") throw new Error("name lost after reload");
  await p.fill("كلمة المرور", "Mona2026x");
  await p.fill("تأكيد كلمة المرور", "Mona2026x");
  await p.click("متابعة");
  await p.waitText("تم تأكيد بريدك الإلكتروني");
  await p.click("متابعة");
  await p.click("بطاقة الهوية الوطنية");
  await p.click("متابعة");
  await p.click("تخطي الآن");
  await p.click("تخطي الآن");
  await p.waitPath("/register/pin");
  for (const d of "482915") await p.click(d);
  await p.waitText("أكّد الرقم السري");
  for (const d of "482915") await p.click(d);
  await p.waitPath("/register/done", 10000);
  console.log("BACK STEPS OK");
} catch (e) {
  console.log("FAILED:", e.message);
  await p.shot("zz_back_failure");
  process.exitCode = 1;
} finally {
  if (p.logs.length) console.log("BROWSER LOGS:\n" + p.logs.filter((l) => !l.includes("vibrate")).join("\n"));
  await p.close();
}
