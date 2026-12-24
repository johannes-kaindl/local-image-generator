#!/usr/bin/env node
// Erzeugt styles.css aus den vendorten CSS-Konstanten, in der Reihenfolge, die die App in `styles.ts` nennt: die eigenen Regeln liegen zwischen den Kit-Bausteinen, die Aus-Schaltung `.is-hidden` steht am Ende. Das Kit injiziert kein CSS.
// Aufruf: `npm run styles` (nach jedem Neu-Vendoring); `tests/wiring.test.ts` vergleicht styles.css damit. Die Konstanten sind reine Literale (Kit-Wächter), deshalb genügt der Text zwischen den Backticks.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = "src/vendor/kit-app/local-image-generator/styles.ts";
const KIT = "src/vendor/kit-obsidian";
const SOURCES = [
  [`${KIT}/dropdown-measure.ts`, "DROPDOWN_MEASURE_CSS"],
  [`${KIT}/collapsible.ts`, "COLLAPSIBLE_CSS"],
  [`${KIT}/endpoint-list.ts`, "ENDPOINT_LIST_CSS"],
  [`${KIT}/request-section.ts`, "REQUEST_SECTION_CSS"],
  [`${KIT}/confirm.ts`, "MODAL_TITLE_CSS"],
  [APP, "LOCAL_IMAGE_GENERATOR_CSS"],
  [`${KIT}/hub.ts`, "HUB_CSS"],
  [APP, "LOCAL_IMAGE_GENERATOR_PANEL_CSS"],
  [`${KIT}/crop-modal.ts`, "CROP_MODAL_CSS"],
  [`${KIT}/segmented-control.ts`, "SEGMENTED_CONTROL_CSS"],
  [`${KIT}/setting-body-host.ts`, "SETTING_BODY_HOST_CSS"],
  [APP, "LOCAL_IMAGE_GENERATOR_COMFY_CSS"],
  [`${KIT}/status-indicator.ts`, "STATUS_INDICATOR_CSS"],
  [`${KIT}/settings-overview.ts`, "SETTINGS_OVERVIEW_CSS"],
  [`${KIT}/named-list-settings.ts`, "NAMED_LIST_SETTINGS_CSS"],
  [`${KIT}/setting-status.ts`, "SETTING_STATUS_CSS"],
  [`${KIT}/prompt-text.ts`, "PROMPT_TEXT_CSS"],
  [`${KIT}/model-row.ts`, "MODEL_ROW_CSS"],
  // Skizzen-Fenster hinter dem Knopf „Sketch…" (DrawPad nicht installiert oder nicht bereit).
  [`${KIT}/sketch-surface.ts`, "SKETCH_SURFACE_CSS"],
  [`${KIT}/sketch-modal.ts`, "SKETCH_MODAL_CSS"],
  [APP, "LOCAL_IMAGE_GENERATOR_HIDDEN_CSS"],
];

export function buildStyles() {
  const blocks = SOURCES.map(([file, name]) => {
    const m = new RegExp(`export const ${name}(?::\\s*string)? = (?:[A-Z_]+ \\+ )*\`([^\`]*)\``).exec(readFileSync(join(ROOT, file), "utf8"));
    if (!m) throw new Error(`${name} fehlt in ${file}`);
    return `/* ── ${name} (${file}) ── */\n${m[1].trim()}`;
  });
  return `/* Erzeugt von scripts/build-styles.mjs aus den vendorten CSS-Konstanten — nicht hier ändern, die Quelle liegt in obsidian-kit. Nur Theme-Variablen (UI-STANDARD §3). */\n\n${blocks.join("\n\n")}\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) writeFileSync(join(ROOT, "styles.css"), buildStyles());
