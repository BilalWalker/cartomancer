// Place markers and place labels.
// `drawPlaceMarkers` draws in world coordinates: the caller has set the
// camera transform on the canvas. `drawPlaceLabels` draws in screen
// coordinates (CSS pixels): the caller has the identity transform, and text
// is drawn centred vertically on the given y.

import type { PlaceData } from "../types.js";
import { worldToScreen, type Camera, type Point } from "./camera.js";
import type { CanvasInterface } from "./canvas-interface.js";
import { placeLabels, type LabelCandidate } from "./label-placement.js";
import { fillPlaceIcon, ICON_BADGE_RADIUS_PX, isPlaceIcon } from "./place-icons.js";
import type { ResolvedStyle } from "./style.js";
import { isViewError, notice, type Notice, type ViewError } from "./view-errors.js";

/** The label font size is kept between these sizes, in CSS pixels, at every zoom. */
export const LABEL_FONT_MIN_PX = 11;
export const LABEL_FONT_MAX_PX = 16;
/** Default label font size in CSS pixels. */
export const LABEL_FONT_DEFAULT_PX = 12;
/** Marker radius in CSS pixels. */
const MARKER_RADIUS_PX = 5;
/** Space between the label text and the edge of its background, in CSS pixels. */
const LABEL_PADDING_PX = 3;
/** Space between the marker centre and the left edge of its label, in CSS pixels. */
const LABEL_OFFSET_PX = MARKER_RADIUS_PX + 3;

function zoomNotice(): Notice {
  return notice('The input "zoom" must be a finite number above 0, so nothing was drawn.');
}

function badPlace(place: PlaceData): boolean {
  return !Number.isFinite(place.x) || !Number.isFinite(place.y);
}

function emptyName(place: PlaceData): boolean {
  return typeof place.name !== "string" || place.name.trim() === "";
}

function emptyNameNotice(place: PlaceData): Notice {
  return notice(
    `The place "${place.id}" has an empty name, so its marker is drawn without a label.`,
  );
}

/** Draws one round marker per place. A place with a position that is not finite is skipped. */
export function drawPlaceMarkers(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  places: readonly PlaceData[],
  camera: Camera,
): Notice[] {
  if (!Number.isFinite(camera.zoom) || camera.zoom <= 0) return [zoomNotice()];
  const notices: Notice[] = [];
  const radius = MARKER_RADIUS_PX / camera.zoom;
  canvas.setFillColor(style.placeLabelTextColor);
  canvas.setStrokeColor(style.placeLabelBackgroundColor);
  canvas.setLineWidth(1.5 / camera.zoom);
  canvas.setLineDash([]);
  for (const place of places) {
    if (badPlace(place)) {
      notices.push(
        notice(`The place "${place.id}" has a position that is not finite, so it was not drawn.`),
      );
      continue;
    }
    if (emptyName(place)) notices.push(emptyNameNotice(place));
    if (isPlaceIcon(place.icon)) {
      // A badge in the place's colour with the icon on it, upright whatever the camera's turn.
      const badge = ICON_BADGE_RADIUS_PX / camera.zoom;
      canvas.setFillColor(place.color ?? style.placeLabelTextColor);
      canvas.beginPath();
      canvas.arc(place.x, place.y, badge, 0, Math.PI * 2);
      canvas.fill();
      canvas.stroke();
      canvas.setFillColor(style.placeLabelBackgroundColor);
      fillPlaceIcon(canvas, place.icon, place.x, place.y, badge, (-camera.rotationDegrees * Math.PI) / 180);
      canvas.setFillColor(style.placeLabelTextColor);
      continue;
    }
    canvas.beginPath();
    canvas.arc(place.x, place.y, radius, 0, Math.PI * 2);
    canvas.fill();
    canvas.stroke();
  }
  return notices;
}

/** Where the place labels of one frame go: worked out once, then painted, and street names keep clear of them. */
export interface PlaceLabelLayout {
  notices: Notice[];
  font: string;
  /** The labels that fit, in drawing order: the name and its rectangle in CSS pixels. */
  labels: { name: string; rect: { x: number; y: number; width: number; height: number } }[];
  /** The middle of every place marker on the screen, also of a place whose label did not fit. */
  markers: Point[];
}

/**
 * Works out the place labels chosen by `placeLabels`, without drawing. The
 * destination place is placed first. `fontPx` is kept between 11 and 16.
 */
export function layoutPlaceLabels(
  canvas: CanvasInterface,
  places: readonly PlaceData[],
  camera: Camera,
  destinationPlaceId?: string,
  fontPx: number = LABEL_FONT_DEFAULT_PX,
  project: (point: Point) => Point | ViewError = (point) => worldToScreen(camera, point),
): PlaceLabelLayout {
  const size = Math.min(
    LABEL_FONT_MAX_PX,
    Math.max(LABEL_FONT_MIN_PX, Number.isFinite(fontPx) ? fontPx : LABEL_FONT_DEFAULT_PX),
  );
  const font = `${size}px sans-serif`;
  if (!Number.isFinite(camera.zoom) || camera.zoom <= 0) return { notices: [zoomNotice()], font, labels: [], markers: [] };
  const notices: Notice[] = [];
  const candidates: LabelCandidate[] = [];
  const names = new Map<string, string>();
  const markers: Point[] = [];
  for (const place of places) {
    if (badPlace(place)) {
      notices.push(
        notice(`The place "${place.id}" has a position that is not finite, so it was not drawn.`),
      );
      continue;
    }
    if (emptyName(place)) {
      notices.push(emptyNameNotice(place));
      continue;
    }
    const screen = project({ x: place.x, y: place.y });
    if (isViewError(screen)) {
      notices.push(notice(screen.message));
      continue;
    }
    markers.push({ x: screen.x, y: screen.y });
    const measured = canvas.measureText(place.name, font);
    const width = measured.width + 2 * LABEL_PADDING_PX;
    const height = measured.height + 2 * LABEL_PADDING_PX;
    names.set(place.id, place.name);
    candidates.push({
      placeId: place.id,
      priority: place.id === destinationPlaceId ? 0 : 1,
      screenX: screen.x + LABEL_OFFSET_PX,
      screenY: screen.y - height / 2,
      width,
      height,
    });
  }
  const placement = placeLabels(candidates, {
    width: camera.viewportWidth,
    height: camera.viewportHeight,
  });
  notices.push(...placement.notices);
  return {
    notices,
    font,
    labels: placement.labels.map((label) => ({ name: names.get(label.placeId) ?? "", rect: label.rect })),
    markers,
  };
}

/** Paints a layout of place labels: a background rectangle in the label background colour and the name in the label text colour. */
export function paintPlaceLabels(canvas: CanvasInterface, style: ResolvedStyle, layout: PlaceLabelLayout): void {
  if (layout.labels.length === 0 && layout.notices.some((n) => n.message === zoomNotice().message)) return;
  canvas.setLineDash([]);
  for (const label of layout.labels) {
    const { x, y, width, height } = label.rect;
    canvas.setFillColor(style.placeLabelBackgroundColor);
    canvas.beginPath();
    canvas.moveTo(x, y);
    canvas.lineTo(x + width, y);
    canvas.lineTo(x + width, y + height);
    canvas.lineTo(x, y + height);
    canvas.closePath();
    canvas.fill();
    canvas.setFillColor(style.placeLabelTextColor);
    canvas.drawText(label.name, x + LABEL_PADDING_PX, y + height / 2, layout.font, "left");
  }
}

/**
 * Draws the place labels chosen by `placeLabels`: a background rectangle in
 * the label background colour and the name in the label text colour. The
 * destination place is placed first. `fontPx` is kept between 11 and 16.
 */
export function drawPlaceLabels(
  canvas: CanvasInterface,
  style: ResolvedStyle,
  places: readonly PlaceData[],
  camera: Camera,
  destinationPlaceId?: string,
  fontPx: number = LABEL_FONT_DEFAULT_PX,
  project: (point: Point) => Point | ViewError = (point) => worldToScreen(camera, point),
): Notice[] {
  const layout = layoutPlaceLabels(canvas, places, camera, destinationPlaceId, fontPx, project);
  paintPlaceLabels(canvas, style, layout);
  return layout.notices;
}

/** How far a street name keeps from a place marker, in CSS pixels. */
export const PLACE_MARKER_CLEAR_PX = MARKER_RADIUS_PX + 4;
