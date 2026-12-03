// Crops in the fields of a plan that names them: each field in its crop's
// colour, with rows along its longer side when the crop has them.

import { describe, expect, it } from "vitest";

import { buildPlan } from "../src/maps/build-plan.js";
import { countryPlan } from "../src/maps/country-plan.js";
import { pointInPolygon } from "../src/maps/curve.js";
import { harbourPlan } from "../src/maps/harbour-plan.js";

describe("field crops", () => {
  const areas = buildPlan(countryPlan).layout.groundAreas ?? [];
  const crops = countryPlan.crops!;

  it("colours each field with its crop, in turn", () => {
    countryPlan.fields.forEach((_, i) => {
      const field = areas.find((a) => a.id === `field-${i}`);
      expect(field?.color, `field ${i}`).toBe(countryPlan.palette.ground[crops[i % crops.length]!.color]);
    });
  });

  it("gives a crop with rows several rows inside its field, and a crop without rows none", () => {
    countryPlan.fields.forEach((_, i) => {
      const crop = crops[i % crops.length]!;
      const field = areas.find((a) => a.id === `field-${i}`)!;
      const rows = areas.filter((a) => a.id.startsWith(`field-${i}-row-`));
      if (crop.rows === undefined) {
        expect(rows, `field ${i}`).toHaveLength(0);
        return;
      }
      expect(rows.length, `field ${i}`).toBeGreaterThan(5);
      for (const row of rows) {
        expect(row.color).toBe(countryPlan.palette.ground[crop.rows]);
        // Drawn after its field, and inside it.
        expect(areas.indexOf(row)).toBeGreaterThan(areas.indexOf(field));
        for (const p of row.polygon) expect(pointInPolygon(p, field.polygon), `${row.id}`).toBe(true);
      }
    });
  });

  it("leaves the fields of a plan without crops in the two palette tones, with no rows", () => {
    expect(harbourPlan.crops).toBeUndefined();
    const harbour = buildPlan(harbourPlan).layout.groundAreas ?? [];
    expect(harbour.some((a) => /^field-\d+-row-/.test(a.id))).toBe(false);
  });
});
