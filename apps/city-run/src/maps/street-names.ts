// Names for the streets of a map. Invented words; every map gets its own
// run of them, and the same map always gets the same names. A street that
// has a name of its own in the plan keeps it.

/** First words of street names: trees, shore birds, things of a harbour and a valley. */
export const STREET_WORDS: readonly string[] = [
  "Gull",
  "Cedar",
  "Anchor",
  "Willow",
  "Tern",
  "Juniper",
  "Lantern",
  "Alder",
  "Kelp",
  "Larch",
  "Compass",
  "Rowan",
  "Heron",
  "Hazel",
  "Beacon",
  "Linden",
  "Pebble",
  "Aspen",
  "Marram",
  "Maple",
  "Cooper",
  "Birch",
  "Sailmaker",
  "Elder",
  "Driftwood",
  "Poplar",
  "Plover",
  "Yarrow",
  "Mooring",
  "Thistle",
  "Curlew",
  "Bramble",
  "Capstan",
  "Fennel",
  "Osprey",
  "Sorrel",
  "Wharf",
  "Clover",
  "Sandpiper",
  "Heather",
];

type Kind = "main" | "side" | "footpath" | "corridor";

/** Second words by the kind of road, used in turn. */
const ENDINGS: Readonly<Record<Kind, readonly string[]>> = {
  main: ["Avenue", "Road"],
  side: ["Street", "Lane", "Row"],
  footpath: ["Walk", "Path"],
  corridor: ["Passage"],
};

/** The name of street number `index` of a map whose names start at word `offset`. */
export function streetName(index: number, kind: Kind, offset = 0): string {
  const word = STREET_WORDS[(index + offset) % STREET_WORDS.length] as string;
  const endings = ENDINGS[kind];
  return `${word} ${endings[Math.floor((index + offset) / STREET_WORDS.length + index) % endings.length] as string}`;
}

/**
 * The streets with a name each: a street's own name when it has one, else
 * the next name of the list. No two streets of one map share a made-up name
 * while the map has fewer streets than the list has words.
 */
export function withStreetNames<T extends { kind: Kind; name?: string }>(streets: readonly T[], offset = 0): T[] {
  let next = 0;
  return streets.map((street) => {
    if (typeof street.name === "string" && street.name !== "") return street;
    const named = { ...street, name: streetName(next, street.kind, offset) };
    next += 1;
    return named;
  });
}
