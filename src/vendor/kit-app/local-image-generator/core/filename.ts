// vendored from obsidian-kit@0.169.0, src/apps/local-image-generator/core/filename.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { applyPolicy, DEFAULT_FILENAME_POLICY } from "../../../kit/filename-policy";
import { localFileStamp, localIso } from "../../../kit/local-stamp";
import { baseName, splitFileName } from "../../../kit/rel-path";
import type { GenParams } from "./viewmodel";
// Dateinamens-Schema: lig-<YYYYMMDD-HHmmss>-s<seed>.png
export function buildImageFilename(d: Date, seed: number): string {
  return `lig-${localFileStamp(d, { compact: true, seconds: true })}-s${seed}.png`;
}

// Notiz-Dateiname: "<Prompt-Slug, max 60> - <seed>.md", nach Jays
// handgebautem Vorbild aus dem Smoke-Test ("Apple - Sumi-e painting - 199801046.md").
const SLUG_MAX = 60;

/** Prompt oder Quellname als ein Namenssegment nach der Standard-Richtlinie (code-kit `filename-policy`), "" wenn nichts
 *  Lesbares übrig bleibt. Art `folder`: das Segment hat keine Endung, ein Punkt im Text („f1.4“) ist keine. */
function segmentOf(text: string): string {
  const r = applyPolicy(text.replace(/\s+/g, " "), DEFAULT_FILENAME_POLICY, "folder");
  return r.hits.some((h) => h.rule === "empty") || /^[-_ —]*$/.test(r.name) ? "" : r.name;
}

export function buildNoteFilename(prompt: string, seed: number): string {
  const slug = segmentOf(prompt).slice(0, SLUG_MAX).trim();
  return slug === "" ? `lig-${seed}.md` : `${slug} - ${seed}.md`;
}

// Lokaler ISO-8601-Zeitstempel ohne Zeitzone für das Frontmatter-Feld `created`.
// Bewusst lokal, nicht UTC: die Notiz dokumentiert, wann JAY das Bild gemacht hat.
export function isoStamp(d: Date): string {
  return localIso(d, { seconds: true, offset: false });
}

/** Stamm der Quelldatei fuer ein Hochskalieren, oder null ohne benennbare Quelle (API-Bytes). */
function upscaleStem(p: GenParams): string | null {
  if (p.initImage === null) return null;
  const stem = segmentOf(splitFileName(baseName(p.initImage)).stem);
  return stem === "" ? null : `${stem}-upscale`;
}

/** Dateiname des Ergebnisbildes. Hochskalieren hat keinen Seed: es heisst nach der Quelle (`turm-upscale.png`), ohne
 *  Quelle nach dem Zeitstempel. Erzeugen und Bearbeiten behalten `lig-<Stempel>-s<seed>.png`. */
export function imageFilenameFor(p: GenParams): string {
  if (p.task !== "upscale") return buildImageFilename(new Date(p.date), p.seed);
  return `${upscaleStem(p) ?? `lig-${localFileStamp(new Date(p.date), { compact: true, seconds: true })}-upscale`}.png`;
}

/** Dateiname der Ergebnis-Notiz, nach derselben Regel wie `imageFilenameFor`. */
export function noteFilenameFor(p: GenParams): string {
  if (p.task !== "upscale") return buildNoteFilename(p.prompt, p.seed);
  return `${upscaleStem(p) ?? `lig-${localFileStamp(new Date(p.date), { compact: true, seconds: true })}-upscale`}.md`;
}
