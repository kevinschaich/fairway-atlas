// Writes public/hole/<slug>.html for every hole in src/game/hole-pages.js. Each page carries that hole's link-card
// tags (the picture is public/hole/<slug>.jpg) and sends a visitor straight to the hole. Run: node scripts/hole-pages.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { HOLE_PAGES } from "../src/game/hole-pages.js";
const SITE = "https://kevinschaich.com/project/fairway-atlas";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const dir = new URL("../public/hole/", import.meta.url);
await mkdir(dir, { recursive: true });
for (const p of HOLE_PAGES) {
  const play = `../?course=${p.course}&hole=${p.hole}`;
  const title = esc(`${p.name} | Fairway Atlas`);
  const text = esc(`${p.line} Play it in your browser, free, nothing to install.`);
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <meta name="description" content="${text}" />
    <link rel="canonical" href="${SITE}/hole/${p.slug}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${text}" />
    <meta property="og:image" content="${SITE}/hole/${p.slug}.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:url" content="${SITE}/hole/${p.slug}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:creator" content="@kevinschaich" />
    <script>try{sessionStorage.setItem("fa-poster",${JSON.stringify(JSON.stringify({ slug: p.slug, name: p.name }))})}catch(e){}location.replace(${JSON.stringify(play)} + location.hash)</script>
  </head>
  <body style="margin:0;background:#0b0f0c;color:#e8eee4;font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh">
    <a href="${esc(play)}" style="color:inherit">Play ${esc(p.name)}</a>
  </body>
</html>
`;
  await writeFile(new URL(`${p.slug}.html`, dir), html);
}
console.log(`wrote ${HOLE_PAGES.length} hole pages`);
