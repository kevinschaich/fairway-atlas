export const packedFile = (id) => "packed/" + id.replace("/", "-") + ".json.gz";
// The packed course `id`, fetched from this site and unpacked. (If a server already undid the gzip on the way, the
// bytes are the JSON itself.)
export async function loadPacked(id, base, signal) {
  const res = await fetch(base + packedFile(id), { signal });
  if (!res.ok) throw Error("Packed course HTTP " + res.status);
  const buf = new Uint8Array(await res.arrayBuffer());
  const d =
    buf[0] !== 0x1f || buf[1] !== 0x8b
      ? JSON.parse(new TextDecoder().decode(buf))
      : await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
  if (d.canopy) d.canopy = unpackCanopy(d.canopy);
  return d;
}
