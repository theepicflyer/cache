#!/usr/bin/env node
/**
 * npm run screenshot -- / /history [--size 1280x860] [--dark]
 *
 * Starts Cache on a fresh made-up ledger (server/src/seed.ts), signed in as Alex, and saves a PNG of
 * each path to screenshots/ (gitignored). Uses $CHROME_PATH, or Playwright's own Chromium.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.dirname(WEB);
const SERVER = path.join(ROOT, "server");

// --- Cache's made-up data ----------------------------------------------------------------------------

function seedBeforeStart(env) {
  execFileSync(tsx, ["src/seed.ts"], { cwd: SERVER, env, stdio: "ignore" });
}
async function seedAfterSignIn(_api) {}

// --- the rest is the same in Cache and Bao ----------------------------------------------------------

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: { size: { type: "string", default: "390x844" }, dark: { type: "boolean", default: false } },
});
const [width, height] = opts.size.split("x").map(Number);
const tsx = path.join(SERVER, "node_modules", ".bin", "tsx");

execFileSync("npm", ["run", "build"], { cwd: WEB, stdio: ["ignore", "ignore", "inherit"] });

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "screenshot-"));
const port = 8000 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  DATA_DIR: dataDir,
  STATIC_DIR: path.join(WEB, "build"),
  HOST: "127.0.0.1",
  PORT: String(port),
  PUBLIC_URL: base,
  DEV_LOGIN: "true",
  TIMEZONE: "Asia/Singapore",
  OIDC_ISSUER: "",
  ANTHROPIC_API_KEY: "",
};
seedBeforeStart(env);
const server = spawn(tsx, ["src/main.ts"], { cwd: SERVER, env, stdio: ["ignore", "ignore", "inherit"] });
process.on("exit", () => {
  server.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
});
for (let i = 0; ; i++) {
  if (i > 120) throw new Error("the server didn't start");
  if (await fetch(`${base}/api/auth/config`).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 500));
}

// Warren's CSRF guard wants x-warren on API writes.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({
  baseURL: base,
  viewport: { width, height },
  deviceScaleFactor: 2,
  colorScheme: opts.dark ? "dark" : "light",
  reducedMotion: "reduce",
  extraHTTPHeaders: { "x-warren": "1" },
});
await context.request.post("/api/auth/dev-login", { data: { name: "Alex" } });
await seedAfterSignIn(context.request);

const out = path.join(ROOT, "screenshots");
fs.mkdirSync(out, { recursive: true });
const page = await context.newPage();
for (const target of positionals.length ? positionals : ["/"]) {
  await page.goto(target, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const name = target.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "home";
  const file = path.join(out, `${name}${opts.dark ? "-dark" : ""}.png`);
  await page.screenshot({ path: file });
  console.log(file);
}
await browser.close();
process.exit(0);
