// End-to-end: the 6 code boxes (typing, typing over a digit, Backspace, arrows, paste into any box).
// Needs: backend on :8000, frontend on BASE (default http://localhost:5173).
import { launch } from "./cdp.mjs";

const BASE = process.env.BASE || "http://localhost:5173";
const phone = "09" + String(Math.floor(10000000 + Math.random() * 89999999));
const p = await launch();
const step = (s) => console.log("•", s);
const boxes = () => p.evaluate(`[...document.querySelectorAll(".otp-row input")].map(i => i.value).join("")`);
const focused = () => p.evaluate(`[...document.querySelectorAll(".otp-row input")].indexOf(document.activeElement)`);
const type = async (text) => { await p.send("Input.insertText", { text }); await new Promise((r) => setTimeout(r, 80)); };
const press = async (key) => {
  const code = { Backspace: 8, ArrowLeft: 37, ArrowRight: 39 }[key];
  await p.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code: key, windowsVirtualKeyCode: code });
  await p.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code });
  await new Promise((r) => setTimeout(r, 80));
};
const expect = async (want, wantFocus) => {
  const got = await boxes();
  const f = await focused();
  if (got !== want || (wantFocus !== undefined && f !== wantFocus)) {
    throw new Error(`boxes "${got}" focus ${f}, expected "${want}" focus ${wantFocus}`);
  }
};

try {
  await p.goto(BASE + "/register/phone");
  await p.fillSelector("input[type=tel]", phone);
  await p.click("إرسال الرمز");
  await p.waitPath("/register/otp");
  const sms = await (await fetch(`${BASE}/api/v1/sms/inbox?phone=${phone}`)).json();
  const code = sms[0].body.match(/([0-9]{6})/)[1];

  step("layout stays left-to-right in Arabic");
  const dir = await p.evaluate(`getComputedStyle(document.querySelector(".otp-row")).direction`);
  if (dir !== "ltr") throw new Error("otp row direction " + dir);
  const attrs = await p.evaluate(`(() => { const i = document.querySelector(".otp-row input"); return i.inputMode + "/" + i.autocomplete; })()`);
  if (attrs !== "numeric/one-time-code") throw new Error("first box " + attrs);

  step("typing moves forward");
  await p.evaluate(`document.querySelector(".otp-row input").focus()`);
  await type("1"); await type("2"); await type("3");
  await expect("123", 3);

  step("Backspace on an empty box clears the one before and moves back");
  await press("Backspace");
  await expect("12", 2);

  step("arrows move between boxes, typing over a digit replaces it");
  await press("ArrowLeft");
  await expect("12", 1);
  await type("9");
  await expect("19", 2);

  step("tapping a far empty box goes to the first empty one");
  await p.evaluate(`document.querySelectorAll(".otp-row input")[5].focus()`);
  await expect("19", 2);

  step("paste with other text into box 4: all digits in order, then submit");
  await press("Backspace"); await press("Backspace");
  await expect("", 0);
  const pasted = `Your code: ${code.slice(0, 3)} ${code.slice(3)}`;
  await p.evaluate(`(() => {
    const box = document.querySelectorAll(".otp-row input")[3];
    box.focus();
    const dt = new DataTransfer(); dt.setData("text", ${JSON.stringify(pasted)});
    box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  })()`);
  await p.waitPath("/register/personal");
  console.log("OTP BOXES OK");
} catch (e) {
  console.log("FAILED:", e.message);
  await p.shot("zz_otp_failure");
  process.exitCode = 1;
} finally {
  await p.close();
}
