// What a player can post after a shot: one line saying what happened, and a link that opens the same hole on its tee.
// Only outcomes worth telling are offered: the tee shot (where it finished, or the water), and holing out.
import { holePage } from "./hole-pages.js";
const YARD = 0.9144;
const yd = (m) => (m < 9 ? (m / YARD).toFixed(1) : String(Math.round(m / YARD)));
export function shareLine({ name, hole, strokes, complete, last, toPin }) {
  if (!last || !name || !hole) return null;
  const where = `${name}, hole ${hole}`;
  if (complete) return strokes === 1 ? `Hole in one. ${where}.` : `${where}: holed out in ${strokes}.`;
  if (last.stroke !== 1) return null;
  if (last.outcome === "water") return `${where}: tee shot straight into the water.`;
  if (last.outcome === "out of bounds") return `${where}: tee shot out of bounds.`;
  if (!Number.isFinite(toPin)) return null;
  return `${where}: ${yd(toPin)} yd from the pin off the tee.`;
}
/** The link to post: this hole, without the poster's light and graphics settings. A hole with its own page links there,
 *  so the post shows that hole's picture. */
export function shareLink(href, course, hole) {
  const u = new URL(href);
  u.search = "";
  u.hash = "";
  const page = holePage(course, hole);
  if (page) return new URL("hole/" + page.slug, u).href;
  u.searchParams.set("course", course);
  u.searchParams.set("hole", String(hole));
  return u.href.replace(/%2F/g, "/");
}
/** X's compose address with the line, the link and the author filled in. */
export function postURL(text, link) {
  const p = new URLSearchParams({ text: text + " Your turn:", url: link, via: "kevinschaich" });
  return "https://x.com/intent/post?" + p;
}
