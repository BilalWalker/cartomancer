// The ground picture of a built map plan, as SVG text: sea and shore, beach,
// grass, paved centres, fields, woods, hills, rivers with their bridges,
// parks, pavements and jetties. The map file's own ground colour shows
// wherever the picture ends. Pure and deterministic; no kit import.
import { round1, type Point2 } from "./curve.js";
import type { BuiltMap } from "./build-plan.js";
import { blobOutline } from "./plan.js";

/** A road at least this wide gets a casing where the palette has a casing colour. */
const HIGHWAY_WIDTH = 14;

function line(points: readonly Point2[]): string {
  return `M${points.map((p) => `${p.x} ${p.y}`).join("L")}`;
}

function closed(points: readonly Point2[]): string {
  return `${line(points)}Z`;
}

/** A closed smooth curve through the points (Catmull-Rom, as cubic Bezier path data). */
function smoothClosed(points: readonly Point2[]): string {
  const n = points.length;
  const at = (i: number): Point2 => points[((i % n) + n) % n] as Point2;
  let d = `M${at(0).x} ${at(0).y}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    d += `C${round1(p1.x + (p2.x - p0.x) / 6)} ${round1(p1.y + (p2.y - p0.y) / 6)} ${round1(p2.x - (p3.x - p1.x) / 6)} ${round1(p2.y - (p3.y - p1.y) / 6)} ${p2.x} ${p2.y}`;
  }
  return `${d}Z`;
}

function centroid(points: readonly Point2[]): Point2 {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

/** The outline drawn smaller around a point, for the height bands of a hill. */
function shrunk(points: readonly Point2[], about: Point2, factor: number): Point2[] {
  return points.map((p) => ({ x: round1(about.x + (p.x - about.x) * factor), y: round1(about.y + (p.y - about.y) * factor) }));
}

/** The SVG text of the ground picture of a built map. One unit is one world unit. */
export function planGroundSvg(built: BuiltMap): string {
  const { plan } = built;
  const c = plan.palette.ground;
  const { width, height } = plan.world;
  const out: string[] = [];
  const hasSea = plan.lands.length > 0;
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width / plan.picture.scale}" height="${height / plan.picture.scale}" viewBox="0 0 ${width} ${height}">`,
  );
  const landPaths = built.lands.map((land) => (hasSea ? smoothClosed(land) : closed(land)));
  out.push(`<defs>`);
  out.push(`<clipPath id="land">${landPaths.map((d) => `<path d="${d}"/>`).join("")}</clipPath>`);
  out.push(
    `<pattern id="canopy" width="13" height="11" patternUnits="userSpaceOnUse">`,
    `<circle cx="3.5" cy="3" r="3.4" fill="${c.woodLight}"/><circle cx="10" cy="8.2" r="3.1" fill="${c.woodDark}"/>`,
    `</pattern>`,
    `<pattern id="crop" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 2.5H5" stroke="${c.fieldLine}" stroke-width="0.9"/></pattern>`,
    `<radialGradient id="core"><stop offset="0.55" stop-color="${c.paved}"/><stop offset="1" stop-color="${c.paved}" stop-opacity="0"/></radialGradient>`,
  );
  out.push(`</defs>`);

  if (hasSea) {
    out.push(`<rect width="${width}" height="${height}" fill="${c.sea}"/>`);
    // Water grows lighter towards every shore: an outer shelf where the palette has one, then the shallows.
    if (c.shelf !== undefined) {
      out.push(`<g fill="none" stroke="${c.shelf}" stroke-linejoin="round">`);
      for (const d of landPaths) out.push(`<path d="${d}" stroke-width="110"/>`);
      out.push(`</g>`);
    }
    out.push(`<g fill="none" stroke="${c.shallows}" stroke-linejoin="round">`);
    for (const d of landPaths) out.push(`<path d="${d}" stroke-width="46"/>`);
    out.push(`</g>`);
    // A dark line where the land drops into the water.
    if (c.shoreLine !== undefined) {
      out.push(`<g fill="none" stroke="${c.shoreLine}" stroke-linejoin="round">`);
      for (const d of landPaths) out.push(`<path d="${d}" stroke-width="5"/>`);
      out.push(`</g>`);
    }
    for (const d of landPaths) out.push(`<path d="${d}" fill="${c.grass}"/>`);
  } else {
    out.push(`<rect width="${width}" height="${height}" fill="${c.grass}"/>`);
  }

  out.push(`<g clip-path="url(#land)">`);
  // Paved centres.
  for (const district of plan.districts) {
    if (district.paved !== true) continue;
    out.push(`<circle cx="${district.x}" cy="${district.y}" r="${district.r}" fill="url(#core)"/>`);
  }
  // Fields: striped patches in two tones.
  plan.fields.forEach((field, i) => {
    out.push(
      `<g transform="translate(${field.x} ${field.y}) rotate(${field.turn})">`,
      `<rect x="${-field.w / 2}" y="${-field.h / 2}" width="${field.w}" height="${field.h}" rx="5" fill="${i % 2 === 0 ? c.fieldA : c.fieldB}"/>`,
      `<rect x="${-field.w / 2}" y="${-field.h / 2}" width="${field.w}" height="${field.h}" rx="5" fill="url(#crop)"/>`,
      `</g>`,
    );
  });
  // Woods.
  for (const wood of built.woods) {
    const d = smoothClosed(wood.outline);
    out.push(`<path d="${d}" fill="${c.wood}" stroke="${c.wood}" stroke-width="9" stroke-linejoin="round"/>`, `<path d="${d}" fill="url(#canopy)"/>`);
  }
  // Hills: height bands that grow lighter towards the top, a little off centre for the light.
  for (const hill of built.hills) {
    const mid = centroid(hill);
    const top = { x: mid.x - 10, y: mid.y - 14 };
    out.push(`<path d="${smoothClosed(hill)}" fill="${c.rockFoot}" stroke="${c.rockFoot}" stroke-width="16" stroke-linejoin="round"/>`);
    out.push(`<path d="${smoothClosed(shrunk(hill, top, 0.78))}" fill="${c.rock}"/>`);
    out.push(`<path d="${smoothClosed(shrunk(hill, top, 0.54))}" fill="${c.rockLight}"/>`);
    out.push(`<path d="${smoothClosed(shrunk(hill, top, 0.3))}" fill="${c.snow}"/>`);
  }
  // The beach: sand along the inside of every shore.
  if (hasSea && plan.beach > 0) {
    out.push(`<g fill="none" stroke="${c.sand}" stroke-linejoin="round">`);
    for (const d of landPaths) out.push(`<path d="${d}" stroke-width="${plan.beach * 2}"/>`);
    out.push(`</g>`);
  }
  // Wide beaches.
  for (const beach of plan.beaches ?? []) {
    out.push(`<path d="${smoothClosed(blobOutline(beach))}" fill="${c.sand}"/>`);
  }
  // Rivers and lakes, with a bank.
  for (const river of built.rivers) {
    out.push(
      `<path d="${line(river.line)}" fill="none" stroke="${c.bank}" stroke-width="${river.width + 9}" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<path d="${line(river.line)}" fill="none" stroke="${c.water}" stroke-width="${river.width}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  }
  for (const lake of built.lakes) {
    out.push(`<path d="${smoothClosed(lake)}" fill="${c.water}" stroke="${c.bank}" stroke-width="8" stroke-linejoin="round"/>`);
  }
  // Parks: a lawn with a path around a round bed.
  for (const park of built.parks) {
    out.push(
      `<path d="${smoothClosed(park.outline)}" fill="${c.park}"/>`,
      `<circle cx="${park.blob.x}" cy="${park.blob.y}" r="${round1(park.blob.r * 0.52)}" fill="none" stroke="${c.parkPath}" stroke-width="3.5"/>`,
    );
  }
  // Pavements under the streets of built-up areas; a verge under every other road.
  const inTown = (p: Point2): boolean => plan.districts.some((d) => Math.hypot(p.x - d.x, p.y - d.y) <= d.r);
  const pavements: string[] = [];
  const verges: string[] = [];
  for (const chain of built.net.chains) {
    for (let i = 1; i < chain.points.length; i += 1) {
      const a = chain.points[i - 1] as Point2;
      const b = chain.points[i] as Point2;
      const piece = `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke-width="${chain.width + (chain.kind === "footpath" ? 2 : 7)}"/>`;
      if (chain.frontage && inTown({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })) pavements.push(piece);
      else verges.push(piece);
    }
  }
  out.push(`<g fill="none" stroke="${c.verge}" stroke-linecap="round">`, ...verges, `</g>`);
  out.push(`<g fill="none" stroke="${c.sidewalk}" stroke-linecap="round">`, ...pavements, `</g>`);
  // A dark casing under a wide road, so it reads as a highway.
  if (c.casing !== undefined) {
    const casings: string[] = [];
    for (const chain of built.net.chains) {
      if (chain.width < HIGHWAY_WIDTH) continue;
      casings.push(`<path d="${line(chain.points)}" stroke-width="${chain.width + 7}"/>`);
    }
    out.push(`<g fill="none" stroke="${c.casing}" stroke-linecap="round" stroke-linejoin="round">`, ...casings, `</g>`);
  }
  out.push(`</g>`);

  // Bridges: a deck across the river under each road that crosses it.
  for (const river of built.rivers) {
    for (const bridge of river.bridges) {
      const reach = river.width / 2 + 9;
      out.push(
        `<g transform="translate(${bridge.x} ${bridge.y}) rotate(${bridge.angle})">`,
        `<rect x="${-reach}" y="${-bridge.width / 2 - 3.5}" width="${reach * 2}" height="${bridge.width + 7}" rx="2" fill="${c.pierEdge}"/>`,
        `<rect x="${-reach}" y="${-bridge.width / 2 - 2}" width="${reach * 2}" height="${bridge.width + 4}" fill="${c.pier}"/>`,
        `</g>`,
      );
    }
  }
  // Jetties with boats moored along both sides.
  for (const jetty of plan.jetties) {
    const [x1, y1] = jetty.from;
    const [x2, y2] = jetty.to;
    const length = Math.hypot(x2 - x1, y2 - y1);
    const angle = round1((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI);
    out.push(`<g transform="translate(${x1} ${y1}) rotate(${angle})">`);
    out.push(
      `<rect x="0" y="${-jetty.width / 2 - 1}" width="${round1(length)}" height="${jetty.width + 2}" fill="${c.pierEdge}"/>`,
      `<rect x="0" y="${-jetty.width / 2}" width="${round1(length)}" height="${jetty.width}" fill="${c.pier}"/>`,
    );
    for (let k = 0; k < jetty.boats; k += 1) {
      const along = round1(length * 0.28 + ((length * 0.66) / Math.max(1, jetty.boats)) * k);
      const side = k % 2 === 0 ? 1 : -1;
      const y = side === 1 ? jetty.width / 2 + 1.5 : -jetty.width / 2 - 13.5;
      out.push(
        `<rect x="${along}" y="${y}" width="5.5" height="12" rx="2.6" fill="${k % 3 === 0 ? c.boatAlt : c.boat}" stroke="${c.pierEdge}" stroke-width="0.5"/>`,
      );
    }
    out.push(`</g>`);
  }
  out.push(`</svg>`);
  return out.join("\n") + "\n";
}
