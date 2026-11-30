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

  it("the written map is accepted by Engine.loadMap", () => {
    const result = new Engine().loadMap(readFileSync(mapPath, "utf8"));
    expect("errors" in result).toBe(false);
  });
});
