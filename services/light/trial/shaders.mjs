// node shaders.mjs <shaders.js> : compiles every kind of the room's programs in a browser, draws nothing, and says what the compiler says
import { chromium } from "playwright-core";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? "/usr/bin/google-chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
await page.goto("about:blank");
await page.addScriptTag({ path: process.argv[2] });
const told = await page.evaluate(() => window.tried());
console.log(told);
await browser.close();
const lines = told.split("\n"), wrong = lines.filter((line) => /^[a-z]/.test(line) && !line.includes(": ok"));
console.log(`shaders: ${lines.filter((line) => line.includes(": ok")).length} ok, ${wrong.length} not`);
process.exit(wrong.length ? 1 : 0);
