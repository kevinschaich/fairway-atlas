import assert from "node:assert/strict";
import { test } from "node:test";
import { postURL, shareLine, shareLink } from "../src/game/share-line.js";

const base = { name: "Pebble Beach", hole: 7 };
test("a tee shot says how far from the pin it finished", () => {
  assert.equal(shareLine({ ...base, strokes: 1, last: { stroke: 1, outcome: "rest" }, toPin: 2.2 }), "Pebble Beach, hole 7: 2.4 yd from the pin off the tee.");
  assert.equal(shareLine({ ...base, strokes: 1, last: { stroke: 1, outcome: "rest" }, toPin: 40 }), "Pebble Beach, hole 7: 44 yd from the pin off the tee.");
});
test("water, out of bounds and holing out have their own lines", () => {
  assert.equal(shareLine({ ...base, strokes: 2, last: { stroke: 1, outcome: "water" }, toPin: 90 }), "Pebble Beach, hole 7: tee shot straight into the water.");
  assert.equal(shareLine({ ...base, strokes: 2, last: { stroke: 1, outcome: "out of bounds" }, toPin: 90 }), "Pebble Beach, hole 7: tee shot out of bounds.");
  assert.equal(shareLine({ ...base, strokes: 1, complete: true, last: { stroke: 1, holed: true } }), "Hole in one. Pebble Beach, hole 7.");
  assert.equal(shareLine({ ...base, strokes: 3, complete: true, last: { stroke: 3, holed: true } }), "Pebble Beach, hole 7: holed out in 3.");
});
test("nothing is offered before a shot or for a middling second shot", () => {
  assert.equal(shareLine({ ...base, strokes: 0, last: null }), null);
  assert.equal(shareLine({ ...base, strokes: 2, last: { stroke: 2, outcome: "rest" }, toPin: 12 }), null);
});
test("the link names the hole and drops the poster's settings", () => {
  assert.equal(
    shareLink("https://kevinschaich.com/project/fairway-atlas/?course=pebble&hole=3&time=9.5&debug#x", "relation/1783123", 16),
    "https://kevinschaich.com/project/fairway-atlas/?course=relation/1783123&hole=16",
  );
});
test("the compose address carries the line, the link and the author", () => {
  const u = new URL(postURL("A.", "https://e.x/?course=pebble&hole=7"));
  assert.equal(u.origin + u.pathname, "https://x.com/intent/post");
  assert.equal(u.searchParams.get("text"), "A. Your turn:");
  assert.equal(u.searchParams.get("url"), "https://e.x/?course=pebble&hole=7");
  assert.equal(u.searchParams.get("via"), "kevinschaich");
});

test("a hole with its own page links there, and every such page and picture exists", async () => {
  const { HOLE_PAGES } = await import("../src/game/hole-pages.js");
  const { readFile, stat } = await import("node:fs/promises");
  assert.equal(
    shareLink("https://kevinschaich.com/project/fairway-atlas/?course=pebble&time=9.5", "relation/1783123", 17),
    "https://kevinschaich.com/project/fairway-atlas/hole/sawgrass-17",
  );
  for (const p of HOLE_PAGES) {
    const html = await readFile(new URL(`../public/hole/${p.slug}.html`, import.meta.url), "utf8");
    assert.ok(html.includes(`"../?course=${p.course}&hole=${p.hole}"`), p.slug);
    assert.ok(html.includes(`/hole/${p.slug}.jpg`), p.slug);
    assert.ok((await stat(new URL(`../public/hole/${p.slug}.jpg`, import.meta.url))).size > 20000, p.slug);
  }
});
