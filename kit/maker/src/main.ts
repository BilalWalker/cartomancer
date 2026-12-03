// Start-up of the Map_Maker page. The clock and the DOM enter only here and
// under `src/ui/`.

import { Engine, mountFullMap } from "@kit/index.js";
import type { CanvasLike, FullMapCanvas, ImageLookup, LiveRegionElement } from "@kit/index.js";
import { blankDocument } from "./model/blank.js";
import { SavedMark } from "./model/saved-mark.js";
import { DEFAULT_SIZE } from "./model/serialize.js";
import type { Document, ItemRef, Pt } from "./model/types.js";
import { applyTheme } from "./theme.js";
import { installProbe } from "./test-probe.js";
import type { ProbeTarget } from "./test-probe.js";
import { buildingsAdded, buildingsAddedWithin, buildingsRemoved, fillButtonText, status, statusViewProblem, toolTip } from "./voice.js";
import { TOOL_KEYS } from "./keys.js";
import { mountEditorView } from "./ui/editor-view.js";
import type { EditorCanvasElement, MountedEditor } from "./ui/editor-view.js";
import { mountDetailsPanel } from "./ui/details-panel.js";
import { mountLineDetails } from "./ui/line-details.js";
import { mountNodeDetails } from "./ui/node-details.js";
import { pageHistoryKey } from "./ui/page-keys.js";
import { mountStreetFields } from "./ui/street-fields.js";
import { mountStreetHeight } from "./ui/street-height.js";
import type { BoxLike, CheckLike, ChoiceFieldLike, FieldLike, FileFieldLike, NoteLike } from "./ui/dom-like.js";
import { copyText, downloadText } from "./ui/download.js";
import { mountGridPanel } from "./ui/grid-panel.js";
import { mountAreaDetails } from "./ui/area-details.js";
import { mountGroundDetails } from "./ui/ground-details.js";
import { mountBlockDetails } from "./ui/block-details.js";
import { mountPlaceDetails } from "./ui/place-details.js";
import { mountPlaceDialog } from "./ui/place-dialog.js";
import { domRowFactory, mountProblemsPanel } from "./ui/problems-panel.js";
import type { ListLike, RowFactoryDocument } from "./ui/problems-panel.js";
import { mountAutosavePanel, readKept } from "./ui/autosave-panel.js";
import { mountDesigner } from "./ui/designer.js";
import { browserPictureLoader, mountPicturePanel } from "./ui/picture-panel.js";
import type { PictureFileFieldLike, PictureNumberFieldLike } from "./ui/picture-panel.js";
import { mountDock } from "./ui/dock.js";
import { browserStorage } from "./ui/storage.js";
import { mountFirstVisitHint, mountHelpPanel } from "./ui/help-panel.js";
import type { HelpBodyLike, HelpDocument } from "./ui/help-panel.js";
import { mountInput } from "./ui/input.js";
import { clearBuildings, fillBuildings, isFillStyle } from "./model/fill-buildings.js";
import { mountKindChoosers } from "./ui/kind-choosers.js";
import type { KindChooserElements } from "./ui/kind-choosers.js";
import type { ToolState } from "./model/tool-machine.js";
import { mountNewMapDialog } from "./ui/new-map-dialog.js";
import { mountOpenPanel } from "./ui/open-panel.js";
import { mountSavePanel } from "./ui/save-panel.js";
import type { ButtonLike, InputCanvas } from "./ui/input.js";
import { browserScheduler } from "./ui/scheduler.js";
import { domChoiceList, mountTryPanel } from "./ui/try-panel.js";
import type { SelectLike, TryButtonLike } from "./ui/try-panel.js";
import { applyEditing, applyPageText, applyView, editingWidthQuery, layoutFor, wireTabs } from "./ui/page.js";
import type { PageView, TabButton, TabTarget, TextRoot } from "./ui/page.js";

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`missing:${id}`);
  return el;
}

function start(): void {
  const root = document.documentElement;
  applyTheme(root);
  applyPageText(document as unknown as TextRoot);
  // The rail shows icons only: each tool's name and key are its tooltip.
  for (const { tool, key } of TOOL_KEYS) {
    const button = document.getElementById(`tool-${tool}`);
    if (button !== null) button.title = toolTip(button.textContent ?? tool, key);
  }
  // The docked panels fold by their header.
  mountDock(
    document,
    ["designer", "try-it", "details", "problems", "save-panel"].map((id) => {
      const section = byId(id);
      return { section, header: section.querySelector("h2") as HTMLElement };
    }),
  );

  const note = byId("narrow-note");
  const tabs: Record<PageView, TabTarget> = { draw: byId("tab-draw"), try: byId("tab-try") };
  const statusLine = byId("status-line");

  // One listener decides the layout; the rest of the page gets a boolean.
  const wide = window.matchMedia(editingWidthQuery);
  const layout = (): void => {
    applyEditing(root, note, layoutFor(window.innerWidth).editing);
  };
  layout();
  wide.addEventListener("change", () => {
    layout();
    applyView(root, tabs, statusLine, "draw");
    // The Tools are gone on a narrow screen: a finger on the ground pans.
    if (!layoutFor(window.innerWidth).tools) byId("tool-select").click();
  });

  wireTabs(
    { draw: byId("tab-draw") as unknown as TabButton, try: byId("tab-try") as unknown as TabButton },
    (view) => applyView(root, tabs, statusLine, view),
  );

  // The editor canvas, showing an empty Document. The input comes first, so
  // that it decides on pointer-down whether a drag pans (see input.ts).
  const storage = browserStorage(window);
  const opened = readKept(storage, new Engine());
  const doc = opened.kind === "restored" ? opened.doc : blankDocument(DEFAULT_SIZE);
  const canvas = byId("editor-canvas");
  let editor: MountedEditor | undefined;
  // The panels are made after the input, which reports to them through this.
  const hooks: {
    changed?: (doc: Document, selection: ItemRef | null) => void;
    askPlace?: (at: Pt) => void;
    replacing?: () => void;
    openHelp?: () => void;
    syncKinds?: (state: ToolState) => void;
    pictures?: (lookup: ImageLookup) => void;
  } = {};
  const button = (id: string): ButtonLike => byId(id) as unknown as ButtonLike;
  const controller = mountInput(canvas as unknown as InputCanvas, {
    document: doc,
    editor: () => {
      if (editor === undefined) throw new Error("editor-not-mounted");
      return editor;
    },
    statusLine,
    announce: byId("selection-announce"),
    toolHint: byId("tool-hint"),
    toolButtons: {
      select: button("tool-select"),
      road: button("tool-road"),
      place: button("tool-place"),
      area: button("tool-area"),
      block: button("tool-block"),
      building: button("tool-building"),
      picture: button("tool-picture"),
    },
    undoButton: button("btn-undo"),
    redoButton: button("btn-redo"),
    helpButton: button("btn-help"),
    onState: (toolState) => hooks.syncKinds?.(toolState),
    onHelp: () => hooks.openHelp?.(),
    onAskPlace: (at) => hooks.askPlace?.(at),
    onChange: (change) => hooks.changed?.(change.doc, change.selection),
  });
  const chooserParts = (prefix: string): KindChooserElements => ({
    row: byId(`${prefix}-chooser`) as unknown as BoxLike,
    labelText: byId(`${prefix}-chooser-label`),
    list: byId(`${prefix}-chooser-kind`) as unknown as KindChooserElements["list"],
  });
  // Ctrl+Z and Ctrl+Y also work with the focus on a button or a list of the page.
  document.addEventListener("keydown", (event) => {
    const wanted = pageHistoryKey(event, canvas);
    if (wanted === null) return;
    event.preventDefault();
    byId(wanted === "undo" ? "btn-undo" : "btn-redo").click();
  });
  const kindChoosers = mountKindChoosers({
    area: chooserParts("area"),
    block: chooserParts("block"),
    createOption: (value, label) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      return option;
    },
    choose: (choice) => controller.choose(choice),
    focusCanvas: () => canvas.focus(),
  });
  // What the Blocked area tool draws: a blocked area, or a ground shape of one of a few colours.
  const drawsRow = byId("area-draws-row");
  const drawsList = byId("area-draws") as HTMLSelectElement;
  drawsList.addEventListener("change", () => controller.choose({ areaGround: drawsList.value === "" ? null : drawsList.value }));
  // The Road tool's own choice: a curved road. Shown only while the tool is active.
  const curvedRow = byId("road-curved-row");
  const curvedBox = byId("road-curved") as HTMLInputElement;
  curvedBox.addEventListener("change", () => controller.choose({ roadCurved: curvedBox.checked }));
  // And a bridge: the new road passes over the roads it crosses. It shares the row of the curved
  // choice, so the strip under the tools is no taller than it was.
  const bridgeBox = byId("road-over") as HTMLInputElement;
  bridgeBox.addEventListener("change", () => controller.choose({ roadBridge: bridgeBox.checked }));
  // The building designer beside the map, and the Building tool's list of designs.
  const designer = mountDesigner({
    page: document,
    row: byId("building-row"),
    list: byId("building-design") as HTMLSelectElement,
    openButton: byId("btn-designer") as HTMLButtonElement,
    panel: byId("designer"),
    canvas: byId("designer-canvas") as HTMLCanvasElement,
    turnLeft: byId("designer-turn-left") as HTMLButtonElement,
    turnRight: byId("designer-turn-right") as HTMLButtonElement,
    start: byId("designer-start") as HTMLSelectElement,
    name: byId("designer-name") as HTMLInputElement,
    kind: byId("designer-kind") as HTMLSelectElement,
    width: byId("designer-width") as HTMLInputElement,
    depth: byId("designer-depth") as HTMLInputElement,
    height: byId("designer-height") as HTMLInputElement,
    tiers: byId("designer-tiers"),
    addTier: byId("designer-add-tier") as HTMLButtonElement,
    roof: byId("designer-roof") as HTMLSelectElement,
    spire: byId("designer-spire") as HTMLInputElement,
    roofColour: byId("designer-roof-colour") as HTMLInputElement,
    wallColour: byId("designer-wall-colour") as HTMLInputElement,
    message: byId("designer-message"),
    use: byId("designer-use") as HTMLButtonElement,
    save: byId("designer-save") as HTMLButtonElement,
    remove: byId("designer-delete") as HTMLButtonElement,
    close: byId("designer-close") as HTMLButtonElement,
    storage,
    choose: (choice) => controller.choose(choice),
    mount: (target, engine, options) => mountFullMap(target as unknown as FullMapCanvas, engine, options),
  });
  // The Picture tool: a picture to trace over, under the map, and its width and strength.
  const picturePanel = mountPicturePanel({
    row: byId("picture-row") as unknown as BoxLike,
    chooseButton: button("btn-picture-choose"),
    fileField: byId("picture-file") as unknown as PictureFileFieldLike,
    widthField: byId("picture-width") as unknown as PictureNumberFieldLike,
    strengthField: byId("picture-strength") as unknown as PictureNumberFieldLike,
    removeButton: button("btn-picture-remove"),
    message: byId("picture-message"),
    present: () => controller.state.doc,
    commit: (next) => void controller.commit(next),
    loadPicture: browserPictureLoader((file) => createImageBitmap(file)),
    picturesChanged: (lookup) => hooks.pictures?.(lookup),
  });
  picturePanel.show(controller.state.doc);
  hooks.syncKinds = (toolState) => {
    kindChoosers.sync(toolState);
    picturePanel.syncTool(toolState.tool);
    const area = toolState.tool === "area";
    if (drawsRow.hidden === area) drawsRow.hidden = !area;
    const drawn = toolState.areaGround ?? "";
    if (drawsList.value !== drawn) drawsList.value = drawn;
    const road = toolState.tool === "road";
    if (curvedRow.hidden === road) curvedRow.hidden = !road;
    if (curvedBox.checked !== toolState.roadCurved) curvedBox.checked = toolState.roadCurved;
    if (bridgeBox.checked !== toolState.roadBridge) bridgeBox.checked = toolState.roadBridge;
    designer.syncTool(toolState.tool);
  };
  // Fill the streets with buildings: one History step.
  // With a ground shape selected only the streets inside it are filled, so a
  // map can have a centre of one style and suburbs of another.
  const styleList = byId("fill-style") as HTMLSelectElement;
  // The Building tool puts down one building in the same style.
  styleList.addEventListener("change", () => {
    if (isFillStyle(styleList.value)) controller.choose({ buildingStyle: styleList.value });
  });
  const fillButton = byId("btn-fill-buildings");
  fillButton.addEventListener("click", () => {
    const { doc: now, selection } = controller.state;
    const style = isFillStyle(styleList.value) ? styleList.value : "plain";
    const shape = selection?.type === "ground" ? (now.groundAreas ?? []).find((g) => g.id === selection.id) : undefined;
    const result = fillBuildings(now, style, shape?.polygon);
    if (result.buildings === 0) {
      statusLine.textContent = shape === undefined ? status.buildingsNone : status.buildingsNoneWithin;
      return;
    }
    void controller.commit(result.doc);
    statusLine.textContent = shape === undefined ? buildingsAdded(result.buildings) : buildingsAddedWithin(result.buildings);
  });
  byId("btn-clear-buildings").addEventListener("click", () => {
    const result = clearBuildings(controller.state.doc);
    if (result.removed === 0) {
      statusLine.textContent = status.buildingsNoneToRemove;
      return;
    }
    void controller.commit(result.doc);
    statusLine.textContent = buildingsRemoved(result.removed);
  });
  const makeEngine = (): Engine => new Engine();
  // A map taken from the Autosave is not saved to a file, so it counts as changed.
  const saved = new SavedMark(opened.kind === "restored" ? blankDocument(DEFAULT_SIZE) : doc);
  const present = (): Document => controller.history.present;
  const replaceDocument = (next: Document): void => {
    hooks.replacing?.();
    controller.commit(next, { clearSelection: true, fit: true });
    saved.mark(controller.history.present);
  };

  const autosave = mountAutosavePanel({
    scheduler: browserScheduler(window),
    storage,
    now: () => Date.now(),
    clock: (ms) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    opened,
    openNote: byId("autosave-open-note") as unknown as NoteLike,
    ignoreButton: byId("autosave-ignore") as unknown as ButtonLike & { hidden: boolean },
    savedLine: byId("autosave-saved") as unknown as NoteLike,
    refusedLine: byId("autosave-refused") as unknown as NoteLike,
    startOverButton: button("btn-start-over"),
    startOverBox: byId("start-over-dialog") as unknown as BoxLike,
    startOverQuestion: byId("start-over-question") as unknown as NoteLike,
    startOverYes: button("start-over-yes"),
    startOverCancel: button("start-over-cancel"),
    statusLine,
    getDocument: present,
    startOver: () => {
      hooks.replacing?.();
      controller.commit(blankDocument(present().size), { clearSelection: true });
    },
    ignore: () => replaceDocument(blankDocument(DEFAULT_SIZE)),
  });
  window.addEventListener("pagehide", () => autosave.flush());

  mountNewMapDialog({
    box: byId("new-dialog") as unknown as BoxLike,
    widthField: byId("new-width") as unknown as FieldLike,
    heightField: byId("new-height") as unknown as FieldLike,
    errorLine: byId("new-error") as unknown as NoteLike,
    confirmLine: byId("new-confirm") as unknown as NoteLike,
    openButton: button("btn-new"),
    createButton: button("new-create"),
    discardButton: button("new-discard"),
    cancelButton: button("new-cancel"),
    statusLine,
    isDirty: () => saved.isDirty(present()),
    apply: replaceDocument,
    onClosed: () => byId("editor-canvas").focus(),
  });
  mountSavePanel({
    saveButton: button("btn-save"),
    nameField: byId("save-name") as unknown as FieldLike,
    snippetBox: byId("snippet-text"),
    copyButton: button("btn-copy-snippet"),
    statusLine,
    getDocument: present,
    makeEngine,
    download: downloadText,
    copy: copyText,
    onSaved: (savedDoc) => saved.mark(savedDoc),
  });
  mountOpenPanel({
    openButton: button("btn-open"),
    fileField: byId("open-file") as unknown as FileFieldLike,
    notesLine: byId("open-notes") as unknown as NoteLike,
    statusLine,
    makeEngine,
    apply: (opened) => replaceDocument(opened),
  });

  const shown = (): Document => controller.state.doc;
  const details = mountDetailsPanel({
    body: byId("details-body") as unknown as NoteLike,
    form: byId("road-form") as unknown as BoxLike,
    kindField: byId("road-kind") as unknown as FieldLike,
    widthField: byId("road-width") as unknown as FieldLike,
    oneWayField: byId("road-oneway") as unknown as CheckLike,
    reverseButton: button("road-reverse"),
    errorLine: byId("road-error") as unknown as NoteLike,
    statusLine,
    getDocument: shown,
    commit: (next) => void controller.commit(next),
  });
  const streetFields = mountStreetFields({
    nameField: byId("road-name") as unknown as FieldLike,
    speedField: byId("road-speed") as unknown as FieldLike,
    statusLine,
    getDocument: shown,
    commit: (next) => void controller.commit(next),
  });
  const lineDetails = mountLineDetails({
    lineField: byId("road-line") as unknown as CheckLike,
    colourField: byId("road-line-colour") as unknown as FieldLike,
    statusLine,
    getDocument: shown,
    commit: (next) => void controller.commit(next),
  });
  const streetHeight = mountStreetHeight({
    heightField: byId("road-bridge") as unknown as FieldLike,
    statusLine,
    getDocument: shown,
    commit: (next) => void controller.commit(next),
  });
  const nodeDetails = mountNodeDetails({
    form: byId("node-form") as unknown as BoxLike,
    heightField: byId("node-height") as unknown as FieldLike,
    errorLine: byId("node-error") as unknown as NoteLike,
    statusLine,
    getDocument: shown,
    commit: (next) => void controller.commit(next),
  });
  const placeDetails = mountPlaceDetails({
    form: byId("place-form") as unknown as BoxLike,
    nameField: byId("place-name") as unknown as FieldLike,
    categoryField: byId("place-category") as unknown as FieldLike,
    iconField: byId("place-icon") as unknown as FieldLike,
    colorField: byId("place-color") as unknown as FieldLike,
    deleteButton: button("place-delete"),
    errorLine: byId("place-error") as unknown as NoteLike,
    statusLine,
    getDocument: shown,
    commit: (next) => void controller.commit(next),
  });
  const groundDetails = mountGroundDetails({
    form: byId("ground-form") as unknown as BoxLike,
    colourField: byId("ground-colour") as unknown as FieldLike,
    deleteButton: button("ground-delete"),
    carryField: byId("ground-carry") as unknown as CheckLike,
    getCarry: () => controller.state.groundCarries,
    setCarry: (on) => controller.choose({ groundCarries: on }),
    deleteAllButton: button("ground-delete-all"),
    frontButton: button("ground-front"),
    backButton: button("ground-back"),
    statusLine,
    getDocument: shown,
    commit: (next) => void controller.commit(next),
  });
  const areaDetails = mountAreaDetails({
    form: byId("area-form") as unknown as BoxLike,
    kindField: byId("area-kind") as unknown as FieldLike,
    deleteButton: button("area-delete"),
    statusLine,
    getDocument: shown,
    commit: (next) => void controller.commit(next),
  });
  const blockDetails = mountBlockDetails({
    form: byId("block-form") as unknown as BoxLike,
    kindField: byId("block-kind") as unknown as FieldLike,
    widthField: byId("block-width") as unknown as FieldLike,
    depthField: byId("block-depth") as unknown as FieldLike,
    heightField: byId("block-height") as unknown as FieldLike,
    rotationField: byId("block-rotation") as unknown as FieldLike,
    colourField: byId("block-colour") as unknown as FieldLike,
    plainColourButton: button("block-plain-colour"),
    deleteButton: button("block-delete"),
    errorLine: byId("block-error") as unknown as NoteLike,
    statusLine,
    getDocument: shown,
    commit: (next) => void controller.commit(next),
  });
  const placeDialog = mountPlaceDialog({
    box: byId("place-dialog") as unknown as BoxLike,
    nameField: byId("place-add-name") as unknown as FieldLike,
    categoryField: byId("place-add-category") as unknown as FieldLike,
    errorLine: byId("place-add-error") as unknown as NoteLike,
    addButton: button("place-add-confirm"),
    cancelButton: button("place-add-cancel"),
    statusLine,
    add: (at, name, category) => controller.addPlace(at, name, category),
    restoreFocus: () => canvas.focus(),
  });
  hooks.askPlace = (at) => placeDialog.open(at);
  const helpPanel = mountHelpPanel({
    box: byId("help-panel") as unknown as BoxLike,
    body: byId("help-body") as unknown as HelpBodyLike,
    closeButton: byId("help-close") as unknown as BoxLike & { focus(): void },
    document: document as unknown as HelpDocument,
    activeElement: () => document.activeElement as HTMLElement | null,
    fallbackFocus: () => canvas.focus(),
  });
  hooks.openHelp = () => helpPanel.open();

  const problems = mountProblemsPanel({
    scheduler: browserScheduler(window),
    makeEngine,
    body: byId("problems-body"),
    checkingLine: byId("problems-checking"),
    list: byId("problems-list") as unknown as ListLike,
    createRow: domRowFactory(document as unknown as RowFactoryDocument),
    joinButton: byId("btn-join-crossings") as unknown as ButtonLike & { hidden: boolean },
    statusLine,
    getDocument: shown,
    select: (ref) => controller.select(ref),
    bringIntoView: (at) => {
      if (editor === undefined) return;
      if (editor.view.camera.bringIntoView(at)) editor.view.cameraChanged();
    },
    commit: (next) => void controller.commit(next),
    // The marks on the canvas use the same list as the panel.
    onProblems: (list) => editor?.view.setScene({ problems: list }),
  });
  mountGridPanel({
    toggleButton: byId("btn-grid") as unknown as ButtonLike & { textContent: string | null },
    stepField: byId("grid-step") as unknown as ChoiceFieldLike,
    statusLine,
    apply: (step) => controller.choose({ gridStep: step }),
  });

  // Try it: its own canvas and its own Engine, so it does not depend on the
  // editor view. A failure to mount shows a note in the panel only.
  const tryCanvas = byId("try-canvas");
  const createOption = (value: string, label: string): unknown => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
  };
  const tryPanel = mountTryPanel({
    scheduler: browserScheduler(window),
    makeEngine: () => new Engine(),
    mount: mountFullMap,
    canvas: tryCanvas as unknown as FullMapCanvas,
    liveRegion: byId("try-live") as unknown as LiveRegionElement,
    startList: domChoiceList(byId("try-start") as unknown as SelectLike, createOption),
    destinationList: domChoiceList(byId("try-destination") as unknown as SelectLike, createOption),
    flatButton: button("try-flat") as unknown as TryButtonLike,
    tiltedButton: button("try-tilted") as unknown as TryButtonLike,
    modeButton: button("try-mode") as unknown as TryButtonLike,
    fitButton: button("try-fit") as unknown as TryButtonLike,
    guidanceLine: byId("try-guidance") as unknown as NoteLike,
    messageLine: byId("try-message") as unknown as NoteLike,
    images: picturePanel.lookup,
  });
  hooks.pictures = (lookup) => {
    editor?.view.setScene({ images: lookup });
    tryPanel.picturesChanged();
  };
  hooks.replacing = () => tryPanel.willReplace();
  byId("try-it").hidden = false;
  new ResizeObserver(() => tryPanel.sizeChanged(tryCanvas.clientWidth, tryCanvas.clientHeight)).observe(tryCanvas);
  tryPanel.sizeChanged(tryCanvas.clientWidth, tryCanvas.clientHeight);
  tryPanel.runNow(doc);

  let lastDoc: Document | undefined;
  hooks.changed = (changedDoc, selection) => {
    details.show(changedDoc, selection);
    picturePanel.show(changedDoc);
    fillButton.textContent = fillButtonText(selection);
    lineDetails.show(changedDoc, selection);
    streetFields.show(changedDoc, selection);
    nodeDetails.show(changedDoc, selection);
    streetHeight.show(changedDoc, selection);
    placeDetails.show(changedDoc, selection);
    areaDetails.show(changedDoc, selection);
    groundDetails.show(changedDoc, selection);
    blockDetails.show(changedDoc, selection);
    if (changedDoc !== lastDoc) {
      lastDoc = changedDoc;
      autosave.documentChanged(changedDoc);
      problems.documentChanged(changedDoc);
      tryPanel.documentChanged(changedDoc);
    }
  };

  const mounted = mountEditorView(canvas as unknown as EditorCanvasElement, {
    frames: browserScheduler(window),
    document: doc,
    pixelRatio: () => window.devicePixelRatio || 1,
    createOffscreen: (width, height) => new OffscreenCanvas(width, height) as unknown as CanvasLike,
    onNote: (text) => {
      statusLine.textContent = text ?? status.ready;
    },
  });
  if ("message" in mounted) {
    statusLine.textContent = statusViewProblem(mounted.message);
    return;
  }
  editor = mounted;
  // Pictures chosen with the Picture tool are drawn under the map.
  mounted.view.setScene({ images: picturePanel.lookup });
  installProbe(window as unknown as ProbeTarget, window.location.search, {
    getDocument: shown,
    getSelection: () => controller.state.selection,
    getTool: () => controller.state.tool,
    getProblems: () => problems.problems,
    getHistory: () => controller.history,
    getAutosave: () => autosave.status(),
    getTry: () => tryPanel.probe(),
  });
  lastDoc = doc;
  problems.runNow(doc);
  // Last, so that no start-up text replaces it.
  mountFirstVisitHint({ storage, line: statusLine, document: doc });
}

start();
