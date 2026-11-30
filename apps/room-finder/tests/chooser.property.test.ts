import type { PlaceData } from "@kit/index.js";
import fc from "fast-check";
import { describe, it } from "vitest";

import { filterRooms } from "../src/chooser/chooser.js";

// Property 3: Chooser filter is a case-insensitive substring match.
// **Validates: Requirements 3.2**

const text = fc.string({ maxLength: 8 });
const roomArb = fc
  .record({ id: fc.uuid(), name: text, category: text })
  .map((r): PlaceData => ({ ...r, x: 0, y: 0 }));
const roomsArb = fc.array(roomArb, { maxLength: 12 });
// Queries drawn partly from the rooms' own letters so matches really occur.
const queryArb = fc.oneof(text, fc.constantFrom("", " ", "a", "A", "Room"));

describe("Property 3: chooser filter is a case-insensitive substring match", () => {
  it("returns exactly the Rooms whose name or category contains the query, in file order", () => {
    fc.assert(
      fc.property(roomsArb, queryArb, (rooms, query) => {
        const result = filterRooms(rooms, query);
        const expected =
          query.trim() === ""
            ? rooms
            : rooms.filter(
                (r) =>
                  r.name.toLowerCase().includes(query.toLowerCase()) ||
                  r.category.toLowerCase().includes(query.toLowerCase()),
              );
        return result.length === expected.length && result.every((r, i) => r === expected[i]);
      }),
      { numRuns: 200 },
    );
  });

  it("returns all Rooms for an empty query", () => {
    fc.assert(
      fc.property(roomsArb, (rooms) => {
        const result = filterRooms(rooms, "");
        return result.length === rooms.length && result.every((r, i) => r === rooms[i]);
      }),
      { numRuns: 100 },
    );
  });
});
