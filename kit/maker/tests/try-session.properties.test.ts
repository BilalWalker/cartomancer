import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine, isNoUsableRoad, snapToRoad } from "@kit/index.js";
import { documentToText } from "../src/model/serialize.js";
import { TrySession } from "../src/model/try-session.js";
import { checkDocument } from "./generators.js";

describe("Property 14: Try_It stays consistent after edits", () => {
  /** **Validates: Requirements 16.4, 16.6, 16.7, 16.8** */
  it("keeps start and destination, routes between them, clears a deleted destination and returns no route when there is no way", () => {
    fc.assert(
      fc.property(
        checkDocument,
        fc.array(fc.nat(), { minLength: 1, maxLength: 3 }),
        fc.nat(),
        fc.nat(),
        (doc, deletions, startPick, destPick) => {
          fc.pre(doc.places.length >= 2);
          const engine = new Engine();
          const session = new TrySession(engine);
          expect(session.load(documentToText(doc)).ok).toBe(true);

          const start = doc.places[startPick % doc.places.length]!;
          const dest = doc.places[destPick % doc.places.length]!;
          session.setStart({ placeId: start.id });
          session.setDestination({ placeId: dest.id });

          let current = doc;
          let version = engine.getMapVersion();
          for (const pick of deletions) {
            // An edit: delete one Place, or one Road.
            const next =
              pick % 2 === 0 && current.places.length > 0
                ? { ...current, places: current.places.filter((_, i) => i !== pick % current.places.length) }
                : { ...current, roads: current.roads.filter((_, i) => i !== pick % Math.max(1, current.roads.length)) };
            const outcome = session.load(documentToText(next));
            expect(outcome.ok).toBe(true);
            expect(engine.getMapVersion()).toBe(version + 1);
            version += 1;
            current = next;

            const s = session.snapshot();
            const startAlive = current.places.some((p) => p.id === start.id);
            const destAlive = current.places.some((p) => p.id === dest.id);
            if (!destAlive) {
              expect(s.destination).toBeUndefined();
              expect(s.route).toBeUndefined();
              continue;
            }
            expect(s.destination).toEqual({ placeId: dest.id });
            if (startAlive) expect(s.start).toEqual({ placeId: start.id });
            if (s.route !== undefined) {
              expect(s.noWay).toBeUndefined();
              const map = engine.getMap()!;
              const from = snapToRoad(map, s.start && "placeId" in s.start ? current.places.find((p) => p.id === (s.start as { placeId: string }).placeId)! : { x: 0, y: 0 });
              const first = s.route.parts[0];
              if (first !== undefined && !isNoUsableRoad(from)) {
                expect(Math.hypot(first.start.x - from.x, first.start.y - from.y)).toBeLessThan(1e-6);
              }
              const to = snapToRoad(map, current.places.find((p) => p.id === dest.id)!);
              const last = s.route.parts[s.route.parts.length - 1];
              if (last !== undefined && !isNoUsableRoad(to)) {
                expect(Math.hypot(last.end.x - to.x, last.end.y - to.y)).toBeLessThan(1e-6);
              }
            } else {
              expect(s.noWay === undefined && s.destination !== undefined && s.start !== undefined).toBe(false);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
