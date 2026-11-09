// Tiny Chrome DevTools Protocol driver (no dependencies).
// Opens headless Microsoft Edge (or Chrome: set BROWSER=path) and lets the
// tests click, type, read text and take screenshots like a real user.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EDGE = process.env.BROWSER || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
export const SHOTS = process.env.SHOTS || fileURLToPath(new URL("./screenshots/", import.meta.url));
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9333, dark = false, width = 390, height = 844 } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "sp-edge-"));
  const proc = spawn(EDGE, [
    "--headless=new", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--hide-scrollbars", "about:blank",
  ], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map();
  const logs = [];
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === "Runtime.exceptionThrown") logs.push("EXCEPTION " + JSON.stringify(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type))
      logs.push(msg.params.type.toUpperCase() + " " + msg.params.args.map((a) => a.value ?? a.description).join(" "));
    // browser messages such as a blocked file (Content-Security-Policy)
    if (msg.method === "Log.entryAdded" && ["error", "warning"].includes(msg.params.entry.level))
      logs.push("BROWSER " + msg.params.entry.source + ": " + msg.params.entry.text);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, (m) => (m.error ? reject(new Error(method + ": " + m.error.message)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("DOM.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
  // Sudan time zone, so phone fields start with +249 (the tests use Sudan numbers)
  await send("Emulation.setTimezoneOverride", { timezoneId: process.env.TZ_ID || "Africa/Khartoum" });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });

  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("eval failed: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };

  const page = {
    send, evaluate, logs,
    async goto(url) { await send("Page.navigate", { url }); await sleep(900); },
    path: () => evaluate("location.pathname"),
    async waitPath(p, ms = 8000) {
      for (let t = 0; t < ms; t += 150) { if ((await page.path()) === p) return; await sleep(150); }
      throw new Error(`waitPath ${p} but at ${await page.path()}`);
    },
    async waitText(text, ms = 8000) {
      for (let t = 0; t < ms; t += 150) {
        if (await evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`)) return;
        await sleep(150);
      }
      throw new Error(`text not found: ${text}\n--- page text:\n${(await evaluate("document.body.innerText")).slice(0, 600)}`);
    },
    async click(text) {
      const ok = await evaluate(`(() => {
        const els = [...document.querySelectorAll('button, a, label, [role=button]')];
        const want = ${JSON.stringify(text)};
        const el = els.find(e => e.innerText.trim() === want) || els.find(e => e.innerText.trim().includes(want)) || els.find(e => e.getAttribute('aria-label') === want);
        if (!el) return false;
        if (el.disabled) return 'disabled';
        el.click(); return true;
      })()`);
      if (ok !== true) throw new Error(`click "${text}": ${ok === "disabled" ? "button is disabled" : "not found"}`);
      await sleep(250);
    },
    async fill(label, value) {
      const ok = await evaluate(`(() => {
        const lab = [...document.querySelectorAll('label')].find(l => l.innerText.trim() === ${JSON.stringify(label)});
        const el = lab && (document.getElementById(lab.htmlFor) || lab.querySelector('input'));
        if (!el) return false;
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
        Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      if (!ok) throw new Error(`fill: label "${label}" not found`);
      await sleep(100);
    },
    async fillSelector(sel, value) {
      for (let i = 0; i < 40 && !(await evaluate(`!!document.querySelector(${JSON.stringify(sel)})`)); i++) await sleep(100);
      await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)});
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await sleep(150);
    },
    async selectValue(sel, value) {
      await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)});
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await sleep(150);
    },
    async setFiles(selector, files) {
      const { root } = await send("DOM.getDocument", { depth: -1 });
      const { nodeIds } = await send("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
      for (const nodeId of nodeIds) await send("DOM.setFileInputFiles", { nodeId, files });
      await sleep(300);
      return nodeIds.length;
    },
    async key(k) {
      await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, text: k });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key: k });
      await sleep(60);
    },
    async shot(name) {
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(SHOTS, name + ".png"), Buffer.from(data, "base64"));
    },
    async close() { try { ws.close(); } catch {} proc.kill(); },
  };
  return page;
}
