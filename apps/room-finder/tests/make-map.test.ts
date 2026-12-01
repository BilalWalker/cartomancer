import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { clinicFloorPlanText, clinicMapText } from "../scripts/clinic-files.js";

const mapPath = fileURLToPath(new URL("../maps/clinic.map.json", import.meta.url));
const planPath = fileURLToPath(
  new URL("../assets/clinic-floor-plan.svg", import.meta.url),
);

describe("generated clinic files", () => {
  it("maps/clinic.map.json equals the builder output (run `npm run make-map` when it differs)", () => {
    expect(readFileSync(mapPath, "utf8")).toBe(clinicMapText());
  });

  it("assets/clinic-floor-plan.svg equals the drawer output (run `npm run make-map` when it differs)", () => {
    expect(readFileSync(planPath, "utf8")).toBe(clinicFloorPlanText());
  });

  it("the written picture carries no Room name, so each name shows once (the kit's label)", () => {
    const plan = readFileSync(planPath, "utf8");
    const map = JSON.parse(readFileSync(mapPath, "utf8")) as { places: { name: string }[] };
    expect(map.places.length).toBeGreaterThanOrEqual(16);
    for (const place of map.places) expect(plan.includes(place.name), place.name).toBe(false);
  });

  it("the written map is accepted by Engine.loadMap", () => {
    const result = new Engine().loadMap(readFileSync(mapPath, "utf8"));
    expect("errors" in result).toBe(false);
  });
});
