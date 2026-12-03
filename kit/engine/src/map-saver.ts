// Map saver: writes a map as text the loader can read back. Keys are written
// in a fixed order so saving the same map always gives the same text.

import { SUPPORTED_FORMAT_VERSIONS } from "./format.js";
import type { BuildingShape, EngineMap, FormatVersion, MapFile } from "./types.js";

const CURRENT_FORMAT_VERSION: FormatVersion =
  SUPPORTED_FORMAT_VERSIONS[SUPPORTED_FORMAT_VERSIONS.length - 1] ?? 1;

/** Build the plain file shape: no derived fields, no absent optional fields. */
function toFile(map: EngineMap): MapFile {
  const file: MapFile = {
    formatVersion: CURRENT_FORMAT_VERSION,
    nodes: map.nodes.map((n) => ({
      id: n.id,
      x: n.x,
      y: n.y,
      ...(n.elevation !== undefined ? { elevation: n.elevation } : {}),
    })),
    roads: map.roads.map((r) => ({
      id: r.id,
      fromNodeId: r.fromNodeId,
      toNodeId: r.toNodeId,
      width: r.width,
      kind: r.kind,
      ...(r.oneWay !== undefined ? { oneWay: r.oneWay } : {}),
      ...(r.centerLine !== undefined ? { centerLine: r.centerLine } : {}),
      ...(r.speed !== undefined ? { speed: r.speed } : {}),
      ...(r.name !== undefined ? { name: r.name } : {}),
    })),
    places: map.places.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      x: p.x,
      y: p.y,
      ...(p.icon !== undefined ? { icon: p.icon } : {}),
      ...(p.color !== undefined ? { color: p.color } : {}),
    })),
    blockedAreas: map.blockedAreas.map((a) => ({
      id: a.id,
      kind: a.kind,
      polygon: a.polygon.map((p) => ({ x: p.x, y: p.y })),
    })),
    props: map.props.map((p) => ({
      id: p.id,
      kind: p.kind,
      x: p.x,
      y: p.y,
      width: p.width,
      height: p.height,
      rotationDegrees: p.rotationDegrees,
      ...(p.color !== undefined ? { color: p.color } : {}),
      ...(p.sideColor !== undefined ? { sideColor: p.sideColor } : {}),
      ...(p.blockHeight !== undefined ? { blockHeight: p.blockHeight } : {}),
      ...(p.shape !== undefined ? { shape: copyShape(p.shape) } : {}),
    })),
    style: {
      colors: { ...map.style.colors },
      lineStyles: Object.fromEntries(
        Object.entries(map.style.lineStyles).map(([name, line]) => [
          name,
          {
            ...(line.dash !== undefined ? { dash: [...line.dash] } : {}),
            width: line.width,
          },
        ]),
      ),
    },
  };
  // The optional fields are placed before style in the text by the order below.
  const groundAreas =
    map.groundAreas === undefined
      ? {}
      : {
          groundAreas: map.groundAreas.map((g) => ({
            id: g.id,
            color: g.color,
            polygon: g.polygon.map((p) => ({ x: p.x, y: p.y })),
          })),
        };
  const b = map.backgroundPicture;
  const backgroundPicture =
    b === undefined ? {} : { backgroundPicture: { ref: b.ref, scale: b.scale, opacity: b.opacity } };
  if (map.groundAreas !== undefined || b !== undefined) {
    return {
      formatVersion: file.formatVersion,
      nodes: file.nodes,
      roads: file.roads,
      places: file.places,
      blockedAreas: file.blockedAreas,
      props: file.props,
      ...groundAreas,
      ...backgroundPicture,
      style: file.style,
    };
  }
  return file;
}

/** Write a map as map file text. */
export function saveMap(map: EngineMap): string {
  return JSON.stringify(toFile(map), null, 2) + "\n";
}

/** A copy of a building shape with its fields in a fixed order. */
function copyShape(shape: BuildingShape): BuildingShape {
  return {
    ...(shape.tiers !== undefined ? { tiers: shape.tiers.map((t) => ({ inset: t.inset, height: t.height })) } : {}),
    ...(shape.roof !== undefined ? { roof: shape.roof } : {}),
    ...(shape.spireHeight !== undefined ? { spireHeight: shape.spireHeight } : {}),
  };
}
