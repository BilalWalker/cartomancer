// The search of a Chooser finds a Room by the kind name a visitor reads
// after the Room, not only by the kind id of the map file.
import { describe, expect, it } from "vitest";
import type { PlaceData } from "@kit/index.js";
import { filterRooms } from "../src/chooser/chooser.js";
import { kindLabel } from "../src/voice.js";

function room(id: string, name: string, category: string): PlaceData {
  return { id, name, category, x: 0, y: 0 } as PlaceData;
}

const rooms = [
  room("r1", "Exam 1", "exam"),
  room("r2", "Records", "office"),
  room("r3", "Front desk", "service"),
  room("r4", "Toilets", "facilities"),
];

describe("filterRooms with the kind names a visitor reads", () => {
  it("finds a Room by a word of its kind name that is not in the kind id", () => {
    expect(filterRooms(rooms, "staff", kindLabel).map((r) => r.id)).toEqual(["r2"]);
    expect(filterRooms(rooms, "point", kindLabel).map((r) => r.id)).toEqual(["r3"]);
    expect(filterRooms(rooms, "SERVICE POINT", kindLabel).map((r) => r.id)).toEqual(["r3"]);
  });

  it("still finds by name and by kind id, in file order", () => {
    expect(filterRooms(rooms, "exam", kindLabel).map((r) => r.id)).toEqual(["r1"]);
    expect(filterRooms(rooms, "office", kindLabel).map((r) => r.id)).toEqual(["r2"]);
    expect(filterRooms(rooms, "", kindLabel)).toHaveLength(4);
  });

  it("without kind names matches name and kind id only", () => {
    expect(filterRooms(rooms, "staff")).toEqual([]);
  });
});
