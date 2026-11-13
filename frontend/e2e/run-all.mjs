// Run every end-to-end test one after the other.
//   npm run e2e            (dev server on :5173 + backend on :8000 + seed data)
//   npm run e2e -- pwa     (also the PWA test: needs "npm run preview" on :4173)
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const tests = ["register", "otp", "back", "app", "contacts", "services"];
if (process.argv.includes("pwa")) tests.push("pwa");

let failed = 0;
for (const name of tests) {
  console.log(`\n===== ${name} =====`);
  const file = fileURLToPath(new URL(`./${name}.mjs`, import.meta.url));
  const r = spawnSync(process.execPath, [file], { stdio: "inherit" });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} test file(s) FAILED` : "\nAll end-to-end tests passed");
process.exit(failed ? 1 : 0);
