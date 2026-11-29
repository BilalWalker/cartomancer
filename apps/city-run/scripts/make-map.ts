// Writes maps/city.map.json from the layout and the palette.
// Run with: npm run make-map
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { cityMapText } from "../src/city-map-text.js";

const target = fileURLToPath(new URL("../maps/city.map.json", import.meta.url));
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, cityMapText(), "utf8");
console.log(`Wrote ${target}`);
