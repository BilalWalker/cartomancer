// Draws a built map plan as one flat picture, for checking a plan by eye:
// the ground areas with the roads, building footprints and places on top.
// Run with: npx vite-node scripts/preview-plan.ts <plan id> <output.svg>
import { writeFileSync } from "node:fs";

import { PLANS } from "../src/maps/index.js";
import { buildPlan } from "../src/maps/build-plan.js";

const [id, target] = process.argv.slice(2);
const plan = PLANS.find((p) => p.id === id);
if (plan === undefined || target === undefined) {
  console.error(`usage: preview-plan <${PLANS.map((p) => p.id).join("|")}> <output.svg>`);
  process.exit(1);
}
const started = Date.now();
const built = buildPlan(plan);
const { layout } = built;
const colors = plan.palette.colors;
const nodes = new Map(layout.nodes.map((n) => [n.id, n]));
const ground = [
  `<rect width="${plan.world.width}" height="${plan.world.height}" fill="${colors.ground}"/>`,
  ...(layout.groundAreas ?? []).map((g) => `<path d="M${g.polygon.map((p) => `${p.x} ${p.y}`).join("L")}Z" fill="${g.color}"/>`),
].join("\n");
const out: string[] = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="${plan.world.width}" height="${plan.world.height}" viewBox="0 0 ${plan.world.width} ${plan.world.height}">`,
  ground,
];
for (const area of layout.blockedAreas) {
  out.push(`<path d="M${area.polygon.map((p) => `${p.x} ${p.y}`).join("L")}Z" fill="${colors[`blockedArea.${area.kind}`]}" fill-opacity="0.5"/>`);
}
for (const pass of ["outline", "fill"] as const) {
  for (const road of layout.roads) {
    const a = nodes.get(road.fromNodeId)!;
    const b = nodes.get(road.toNodeId)!;
    out.push(
      `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke-linecap="round" stroke="${pass === "outline" ? colors.roadOutline : colors[`road.${road.kind}`]}" stroke-width="${pass === "outline" ? road.width + 2 : road.width}"/>`,
    );
  }
}
for (const prop of layout.props) {
  if (prop.kind === "tree") {
    out.push(`<circle cx="${prop.x}" cy="${prop.y}" r="${prop.width / 2}" fill="#7fa56a"/>`);
    continue;
  }
  const shade = Math.round(235 - (prop.blockHeight ?? 6) * 2.4);
  out.push(
    `<rect x="${-prop.width / 2}" y="${-prop.height / 2}" width="${prop.width}" height="${prop.height}" transform="translate(${prop.x} ${prop.y}) rotate(${prop.rotationDegrees})" fill="rgb(${shade},${shade - 30},${shade - 60})" stroke="#5e3d2a" stroke-width="0.6"/>`,
  );
}
for (const place of layout.places) {
  out.push(
    `<circle cx="${place.x}" cy="${place.y}" r="5" fill="#7a1fa2"/>`,
    `<text x="${place.x + 7}" y="${place.y + 4}" font-size="13" font-family="sans-serif" fill="#1f2a2e">${place.name}</text>`,
  );
}
out.push(`</svg>`);
writeFileSync(target, out.join("\n"), "utf8");
const buildings = new Set(layout.props.filter((p) => p.kind !== "tree").map((p) => p.id.replace(/-\d+$/, "")));
console.log(
  `${plan.id}: ${layout.nodes.length} nodes, ${layout.roads.length} roads, ${buildings.size} buildings (${layout.props.filter((p) => p.kind !== "tree").length} parts), ${layout.props.filter((p) => p.kind === "tree").length} trees, ${layout.blockedAreas.length} blocked areas, ${(layout.groundAreas ?? []).length} ground areas, built in ${Date.now() - started} ms`,
);
