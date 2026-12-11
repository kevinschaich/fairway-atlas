// Writes public/hole/<slug>-tall.jpg and -wide.jpg for every hole in src/game/hole-pages.js: the tee view a link to that
// hole lands on, with the HUD hidden. index.html shows it while the course is built.
// Run against a running build: bun run build && bunx vite preview --port 5197, then node scripts/hole-posters.mjs [BASE_URL]
import { HOLE_PAGES } from "../src/game/hole-pages.js";
let puppeteer;
try { puppeteer = (await import("puppeteer-core")).default; } catch { console.error("needs puppeteer-core: bun install"); process.exit(1); }
const base = process.argv[2] || "http://localhost:5197/";
const HIDE = "#root > *:not(#scene){display:none!important} body > *:not(#root){display:none!important}";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "new",
  args: ["--enable-unsafe-webgpu", "--use-angle=metal"],
});
for (const p of HOLE_PAGES)
  for (const [shape, width, height, scale] of [["tall", 390, 844, 2], ["wide", 1440, 810, 1]]) {
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: scale, isMobile: shape === "tall", hasTouch: shape === "tall" });
    await page.setRequestInterception(true);
    page.on("request", (r) => (new URL(r.url()).origin === new URL(base).origin ? r.continue() : r.abort()));
    await page.goto(`${base}?course=${p.course}&hole=${p.hole}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => {
      const c = document.getElementById("cover");   // the picture is taken of the finished tee view, after the cover has lifted
      return /Tap to swing|Take your shot|Space/.test(document.body.innerText) && (!c || c.classList.contains("gone") || c.classList.contains("off"));
    }, { timeout: 120000 });
    await page.addStyleTag({ content: HIDE });
    await new Promise((r) => setTimeout(r, 4000));
    await page.screenshot({ path: new URL(`../public/hole/${p.slug}-${shape}.jpg`, import.meta.url).pathname, type: "jpeg", quality: 82 });
    await page.close();
    console.log("wrote", `${p.slug}-${shape}.jpg`);
  }
await browser.close();
