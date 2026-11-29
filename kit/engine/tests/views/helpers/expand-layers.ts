// Replaces each drawImage of a Canvas_Layer in a list of recorded calls by
// the calls recorded on that layer, so a frame drawn from layers can be
// compared with the same frame drawn directly.

import { RecordingCanvas, type RecordedCall } from "../../../src/views/recording-canvas.js";

export function expandLayers(calls: readonly RecordedCall[]): RecordedCall[] {
  const result: RecordedCall[] = [];
  for (const call of calls) {
    const image = call.args[0];
    if (call.op === "drawImage" && image instanceof RecordingCanvas) {
      result.push(...image.getCalls());
    } else {
      result.push(call);
    }
  }
  return result;
}
