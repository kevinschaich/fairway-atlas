// Holes that have their own page (public/hole/<slug>.html): a link to one shows that hole's picture and name when it is
// posted, then opens the hole on its tee. scripts/hole-pages.mjs writes the pages from this list.
export const HOLE_PAGES = [
  { slug: "pebble-beach-7", course: "pebble", hole: 7, name: "Pebble Beach, hole 7", line: "The short par 3 that drops to a green on the ocean." },
  { slug: "sawgrass-17", course: "relation/1783123", hole: 17, name: "TPC Sawgrass, hole 17", line: "The island green. Water on every side." },
  { slug: "augusta-12", course: "way/871993734", hole: 12, name: "Augusta National, hole 12", line: "Golden Bell: Rae's Creek in front, bunkers behind." },
];
export const holePage = (course, hole) => HOLE_PAGES.find((p) => p.course === course && p.hole === Number(hole));
