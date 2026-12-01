import { describe, expect, it } from "vitest";
import { buildImageFilename, buildNoteFilename, imageFilenameFor, isoStamp, noteFilenameFor } from "../src/core/filename";
import type { GenParams } from "../src/core/viewmodel";
import { firstFreeName } from "../src/vendor/kit/filename-policy";

describe("buildImageFilename", () => {
  it("Schema lig-YYYYMMDD-HHmmss-s<seed>.png", () => {
    const d = new Date(2026, 6, 16, 14, 5, 9); // 16. Juli 2026, 14:05:09 lokal
    expect(buildImageFilename(d, 12345)).toBe("lig-20260716-140509-s12345.png");
  });
});

// Bilder werden ueber `firstFreeName` (code-kit, Stil `dash`) nummeriert (`main.ts::writeImage`): die Form `-2` vor der
// Endung ist die Zusage dieses Plugins an die Bildnamen (vorher `dedupeFilename`), hier festgehalten.
describe("Bildnamen bei Kollision (firstFreeName, Stil dash)", () => {
  const dash = (base: string, taken: Set<string>): string => firstFreeName(base, "file", (p) => taken.has(p), { style: "dash" });
  it("gibt den Basis-Pfad zurück, wenn er frei ist", () => {
    expect(dash("art/pic.png", new Set())).toBe("art/pic.png");
  });
  it("hängt -2 vor .png an, wenn der Basis-Pfad belegt ist", () => {
    expect(dash("art/pic.png", new Set(["art/pic.png"]))).toBe("art/pic-2.png");
  });
  it("zählt hoch, bis ein freier Pfad gefunden ist", () => {
    expect(dash("art/pic.png", new Set(["art/pic.png", "art/pic-2.png", "art/pic-3.png"]))).toBe("art/pic-4.png");
  });
});

describe("buildNoteFilename", () => {
  it("baut Slug + Seed nach dem Muster aus dem Smoke-Test", () => {
    expect(buildNoteFilename("Apple - Sumi-e painting", 199801046)).toBe("Apple - Sumi-e painting - 199801046.md");
  });

  it("entfernt in Obsidian verbotene Zeichen", () => {
    expect(buildNoteFilename('a[b]c#d^e|f/g\\h:i*j?k"l<m>n', 1)).toBe("a b c d e f g h i j k l m n - 1.md");
  });

  it("kollabiert Whitespace", () => {
    expect(buildNoteFilename("a   b\n\nc", 1)).toBe("a b c - 1.md");
  });

  it("kürzt überlange Slugs auf 60 Zeichen", () => {
    const name = buildNoteFilename("x".repeat(80), 1);
    expect(name).toBe(`${"x".repeat(60)} - 1.md`);
  });

  it("lässt am Schnitt keinen Trailing-Space stehen", () => {
    const name = buildNoteFilename(`${"x".repeat(59)}   tail`, 1);
    expect(name).toBe(`${"x".repeat(59)} - 1.md`);
  });

  it("fällt bei leerem Slug auf lig-<seed> zurück", () => {
    expect(buildNoteFilename("", 42)).toBe("lig-42.md");
    expect(buildNoteFilename("   ", 42)).toBe("lig-42.md");
    expect(buildNoteFilename("///", 42)).toBe("lig-42.md");
  });

  it("streift führende Punkte (sonst versteckte Datei)", () => {
    expect(buildNoteFilename("...hidden", 1)).toBe("hidden - 1.md");
    expect(buildNoteFilename("...", 1)).toBe("lig-1.md");
  });

  it("behält Umlaute und Unicode", () => {
    expect(buildNoteFilename("Öl auf Leinwand — Größe", 7)).toBe("Öl auf Leinwand — Größe - 7.md");
  });
});

describe("isoStamp", () => {
  it("formatiert lokale Zeit als ISO-8601 ohne Zeitzone", () => {
    expect(isoStamp(new Date(2026, 6, 16, 21, 52, 43))).toBe("2026-07-16T21:52:43");
  });

  it("füllt einstellige Werte auf", () => {
    expect(isoStamp(new Date(2026, 0, 2, 3, 4, 5))).toBe("2026-01-02T03:04:05");
  });
});

describe("Dateinamen je ComfyUI-Aufgabe", () => {
  const d = new Date("2026-11-22T01:02:03");
  const p = (over: Partial<GenParams>): GenParams => ({
    prompt: "", negativePrompt: "", seed: 0, steps: 0, cfg: null, model: "unknown", width: 4, height: 4,
    date: "2026-11-22T01:02:03", initImage: null, initCrop: null, denoising: null, ...over,
  });

  it("Hochskalieren heißt nach der Quelle mit -upscale", () => {
    expect(imageFilenameFor(p({ task: "upscale", initImage: "Bilder/turm.png" }))).toBe("turm-upscale.png");
    expect(noteFilenameFor(p({ task: "upscale", initImage: "Bilder/turm.png" }))).toBe("turm-upscale.md");
  });

  it("Hochskalieren ohne Quelle (API-Bytes) heißt nach dem Zeitstempel", () => {
    expect(imageFilenameFor(p({ task: "upscale" }))).toBe(`lig-${"20261122-010203"}-upscale.png`);
  });

  it("Erzeugen und Bearbeiten behalten das Schema mit Seed", () => {
    expect(imageFilenameFor(p({ seed: 7 }))).toBe(buildImageFilename(d, 7));
    expect(imageFilenameFor(p({ seed: 7, task: "edit" }))).toBe(buildImageFilename(d, 7));
    expect(noteFilenameFor(p({ seed: 7, prompt: "a cat" }))).toBe(buildNoteFilename("a cat", 7));
  });
});
