// The Chooser filter: pure, no DOM, no clock.
import type { PlaceData } from "@kit/index.js";

/**
 * The Rooms whose name or category contains the query, ignoring letter case,
 * in file order. An empty or whitespace-only query returns every Room; any
 * other query is matched as typed, spaces included.
 */
export function filterRooms(rooms: readonly PlaceData[], query: string): PlaceData[] {
  if (query.trim() === "") return [...rooms];
  const needle = query.toLowerCase();
  return rooms.filter(
    (room) =>
      room.name.toLowerCase().includes(needle) || room.category.toLowerCase().includes(needle),
  );
}
