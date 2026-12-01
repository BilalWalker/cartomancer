// Save and Open panels, and the History step the page makes for them.

import { Engine } from "@kit/index.js";
import { describe, expect, it } from "vitest";
import { blankDocument } from "../src/model/blank.js";
import { cleanFileName, DEFAULT_FILE_NAME, planSave } from "../src/model/save.js";
import { documentToText } from "../src/model/serialize.js";
import type { Document } from "../src/model/types.js";
import type { FileLike } from "../src/ui/dom-like.js";
import { mountOpenPanel } from "../src/ui/open-panel.js";
import { mountSavePanel } from "../src/ui/save-panel.js";
import {
  importErrors,
  importNotes,
  openErrors,
  saveErrors,
  snippet,
  statusCopied,
  statusCopyFailed,
  statusOpened,
  statusSaved,
} from "../src/voice.js";
import { FakeButton, FakeField, FakeFileField, FakeNote, fakeFile, settle } from "./fake-dom.js";

const makeEngine = (): Engine => new Engine();
const blank = blankDocument({ width: 800, height: 600 });

/** Two points and a road between them: loads with no Problem. */
const withRoad: Document = {
  ...blank,
  nodes: [
    { id: "n1", x: 100, y: 100 },
    { id: "n2", x: 300, y: 100 },
  ],
  roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" }],
  counters: { ...blank.counters, node: 3, road: 2 },
};

/** A point no road uses: a hint-level Problem, but the kit accepts the file. */
const withLooseNode: Document = { ...withRoad, nodes: [...withRoad.nodes, { id: "n3", x: 500, y: 400 }] };

/** A road to a point that is not there: the kit refuses this file. */
const withKitError: Document = {
  ...blank,
  roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n9", width: 8, kind: "side" }],
};

describe("file name", () => {
  it("uses the default for an empty name and adds the suffix when none is given", () => {
    expect(cleanFileName("")).toBe(DEFAULT_FILE_NAME);
    expect(cleanFileName("   ")).toBe(DEFAULT_FILE_NAME);
    expect(cleanFileName("town")).toBe("town.map.json");
    expect(cleanFileName("town.map.json")).toBe("town.map.json");
    expect(cleanFileName("clinic.json")).toBe("clinic.json");
  });

  it("drops characters that systems refuse", () => {
    expect(cleanFileName("a/b\\c:d")).toBe("abcd.map.json");
    expect(cleanFileName("..")).toBe(DEFAULT_FILE_NAME);
  });
});

describe("plan to save", () => {
  it("writes the text of a clean map", () => {
    const plan = planSave(withRoad, makeEngine, "town");
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.fileName).toBe("town.map.json");
    expect(plan.text).toBe(documentToText(withRoad));
    expect(plan.problems).toEqual([]);
  });

  it("still writes the file when only other Problems exist, and counts them", () => {
    const plan = planSave(withLooseNode, makeEngine, "");
    expect(plan.ok).toBe(true);
    expect(plan.problems.map((p) => p.code)).toEqual(["loose-node"]);
  });

  it("refuses on a kit error and names it", () => {
    const plan = planSave(withKitError, makeEngine, "");
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.fix.code).toBe("kit-error");
  });
});

function saveSetup(doc: Document, options: { copyFails?: boolean } = {}) {
  const t = {
    saveButton: new FakeButton(),
    nameField: new FakeField(),
    snippetBox: { textContent: "" as string | null },
    copyButton: new FakeButton(),
    statusLine: { textContent: "" as string | null },
    downloads: [] as Array<{ fileName: string; text: string }>,
    copied: [] as string[],
    saved: [] as Document[],
  };
  const panel = mountSavePanel({
    ...t,
    getDocument: () => doc,
    makeEngine,
    download: (fileName, text) => void t.downloads.push({ fileName, text }),
    copy: (text) => {
      t.copied.push(text);
      return options.copyFails === true ? Promise.reject(new Error("refused")) : Promise.resolve();
    },
    onSaved: (d) => void t.saved.push(d),
  });
  return { ...t, panel };
}

describe("Save panel", () => {
  it("shows the default name and its snippet before anything is saved", () => {
    const t = saveSetup(withRoad);
    expect(t.nameField.value).toBe("map.map.json");
    expect(t.snippetBox.textContent).toBe(snippet("map.map.json"));
    expect(t.snippetBox.textContent).toContain("engine.loadMap(");
  });

  it("downloads map.map.json and says there is no problem", () => {
    const t = saveSetup(withRoad);
    t.saveButton.click();
    expect(t.downloads).toEqual([{ fileName: "map.map.json", text: documentToText(withRoad) }]);
    expect(t.saved).toEqual([withRoad]);
    expect(t.statusLine.textContent).toBe(statusSaved("map.map.json", 0));
    expect(t.statusLine.textContent).toContain("no problems");
  });

  it("downloads under the name the user gave and keeps the snippet in step", () => {
    const t = saveSetup(withRoad);
    t.nameField.type("harbour");
    expect(t.snippetBox.textContent).toContain("./harbour.map.json");
    t.saveButton.click();
    expect(t.downloads[0]!.fileName).toBe("harbour.map.json");
    expect(t.nameField.value).toBe("harbour.map.json");
  });

  it("downloads with other Problems and says how many", () => {
    const t = saveSetup(withLooseNode);
    t.saveButton.click();
    expect(t.downloads).toHaveLength(1);
    expect(t.statusLine.textContent).toBe(statusSaved("map.map.json", 1));
    expect(t.statusLine.textContent).toContain("1 problem");
  });

  it("refuses on a kit error, names the Problem to fix and downloads nothing", () => {
    const t = saveSetup(withKitError);
    t.saveButton.click();
    expect(t.downloads).toHaveLength(0);
    expect(t.saved).toHaveLength(0);
    const text = t.statusLine.textContent ?? "";
    expect(text).toContain(saveErrors.kitError("").slice(0, 20));
    const plan = planSave(withKitError, makeEngine, "");
    if (plan.ok) throw new Error("expected a refusal");
    expect(text).toContain(String(plan.fix.params["message"]));
  });

  it("copies the snippet and says so, or says it could not", async () => {
    const good = saveSetup(withRoad);
    good.copyButton.click();
    await settle();
    expect(good.copied).toEqual([snippet("map.map.json")]);
    expect(good.statusLine.textContent).toBe(statusCopied);
    const bad = saveSetup(withRoad, { copyFails: true });
    bad.copyButton.click();
    await settle();
    expect(bad.statusLine.textContent).toBe(statusCopyFailed);
  });
});

function openSetup() {
  const t = {
    openButton: new FakeButton(),
    fileField: new FakeFileField(),
    notesLine: new FakeNote(),
    statusLine: { textContent: "" as string | null },
    applied: [] as Array<{ doc: Document; name: string }>,
  };
  const panel = mountOpenPanel({
    ...t,
    makeEngine,
    apply: (doc, name) => void t.applied.push({ doc, name }),
  });
  return { ...t, panel };
}

describe("Open panel", () => {
  it("asks the file chooser to open when the button is pressed", () => {
    const t = openSetup();
    t.openButton.click();
    expect(t.fileField.clicks).toBe(1);
  });

  it("opens a good file through a fresh Engine, with no note", async () => {
    const t = openSetup();
    t.fileField.choose(fakeFile("town.map.json", documentToText(withRoad)));
    await settle();
    expect(t.applied).toHaveLength(1);
    expect(t.applied[0]!.name).toBe("town.map.json");
    expect(t.applied[0]!.doc.roads).toEqual(withRoad.roads);
    expect(t.statusLine.textContent).toBe(statusOpened("town.map.json"));
    expect(t.notesLine.hidden).toBe(true);
    expect(t.fileField.value).toBe("");
  });

  it("tells the user about fields the format does not keep", async () => {
    const t = openSetup();
    const raw = JSON.parse(documentToText(withRoad)) as Record<string, unknown>;
    raw["colour"] = "red";
    t.fileField.choose(fakeFile("odd.map.json", JSON.stringify(raw)));
    await settle();
    expect(t.applied).toHaveLength(1);
    expect(t.notesLine.hidden).toBe(false);
    expect(t.notesLine.textContent).toBe(importNotes.unknownField("file", "colour"));
  });

  it("keeps the Document and says why when the text is not a map", async () => {
    const t = openSetup();
    t.fileField.choose(fakeFile("bad.map.json", "this is not json"));
    await settle();
    expect(t.applied).toHaveLength(0);
    expect(t.statusLine.textContent).toContain(openErrors.refused("").slice(0, 21));
    expect(t.statusLine.textContent).toContain("unchanged");
    expect(t.fileField.value).toBe("");
  });

  it("keeps the Document when the version is wrong", async () => {
    const t = openSetup();
    const raw = JSON.parse(documentToText(withRoad)) as Record<string, unknown>;
    raw["formatVersion"] = 2;
    t.fileField.choose(fakeFile("v2.map.json", JSON.stringify(raw)));
    await settle();
    expect(t.applied).toHaveLength(0);
    expect(t.statusLine.textContent).toContain("unchanged");
  });

  it("refuses a file over 20 MB without reading it", async () => {
    const t = openSetup();
    let read = false;
    const big: FileLike = {
      name: "big.map.json",
      size: 21 * 1024 * 1024,
      text: () => {
        read = true;
        return Promise.resolve("");
      },
    };
    t.fileField.choose(big);
    await settle();
    expect(read).toBe(false);
    expect(t.applied).toHaveLength(0);
    expect(t.statusLine.textContent).toContain(importErrors.tooLarge);
  });

  it("refuses a file that cannot be read as text", async () => {
    const t = openSetup();
    t.fileField.choose({ name: "x.bin", size: 4, text: () => Promise.reject(new Error("no")) });
    await settle();
    expect(t.applied).toHaveLength(0);
    expect(t.statusLine.textContent).toContain(importErrors.notText);
  });

  it("clears the notes of an earlier file when the next one is refused", async () => {
    const t = openSetup();
    const raw = JSON.parse(documentToText(withRoad)) as Record<string, unknown>;
    raw["colour"] = "red";
    t.fileField.choose(fakeFile("odd.map.json", JSON.stringify(raw)));
    await settle();
    expect(t.notesLine.hidden).toBe(false);
    t.fileField.choose(fakeFile("bad.map.json", "{"));
    await settle();
    expect(t.notesLine.hidden).toBe(true);
    expect(t.notesLine.textContent).toBe("");
  });
});
