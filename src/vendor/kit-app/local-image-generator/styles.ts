// vendored from obsidian-kit@0.169.0, src/apps/local-image-generator/styles.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { DROPDOWN_MEASURE_CSS } from "../../kit-obsidian/dropdown-measure";
/** Das Stylesheet des Local Image Generators: nur Theme-Variablen (UI-STANDARD §3). Das Plugin erzeugt daraus mit den Kit-Konstanten seine `styles.css` (Store-Artefakt);
 *  die Reihenfolge ist Teil des Verhaltens: LOCAL_IMAGE_GENERATOR_CSS, HUB_CSS, …_PANEL_CSS, CROP_MODAL_CSS, SEGMENTED_CONTROL_CSS, …_COMFY_CSS, STATUS_INDICATOR_CSS, MODEL_ROW_CSS, …_HIDDEN_CSS. Für das Skizzen-Fenster (Knopf an der Vorlagen-Zeile) `SKETCH_SURFACE_CSS` und `SKETCH_MODAL_CSS` aus dem Kit. Dazu gehören für den Einstellungs-Tab (Runde 2) `NAMED_LIST_SETTINGS_CSS` und `SETTINGS_OVERVIEW_CSS` aus dem Kit: das Plugin setzt sie beim Zusammenbauen ein. */

/** Das eigene Stylesheet (Präfix lig-), erster Teil: Panel, Reglerraster, Karte, Statuszeile. Davor steht nichts, danach HUB_CSS. */
export const LOCAL_IMAGE_GENERATOR_CSS = DROPDOWN_MEASURE_CSS + `
/* local-image-generator — Präfix: lig- · nur Obsidian-Theme-Variablen (UI-STANDARD §3) */
.lig-panel { padding: var(--size-4-4); background: var(--background-primary); display: flex; flex-direction: column; gap: var(--size-4-3); }
.lig-row { display: flex; align-items: center; gap: var(--size-4-2); flex-wrap: wrap; }
.lig-prompt { width: 100%; resize: vertical; }
.lig-label { color: var(--text-muted); font-size: var(--font-ui-small); }
.lig-steps { flex: 1 1 60px; }
.lig-steps-value { min-width: 1.5em; text-align: center; }
.lig-cfg { flex: 1 1 60px; }
.lig-cfg-value { min-width: 1.5em; text-align: center; }
.lig-seed { width: 8em; }
/* Reglerzeile als Raster (drei Spalten: Beschriftung · Regler · Wert). Vorher war sie EINE Flex-Zeile mit Umbruch: Beschriftung, Regler und Wert waren je ein
   eigenes Flex-Kind, und in einem schmalen Panel (300 px) brach die Zeile hinter dem Wert um, die naechste Beschriftung landete am Zeilenende, eine Zeile
   versetzt zum eigenen Regler. Die Gruppen werden immer zusammen versteckt (is-hidden setzt display: none und nimmt sie aus dem Raster), jede Gruppe
   fuellt also genau eine Rasterzeile. Hier darf KEIN display auf einem Kind stehen: .is-hidden (ganz unten) muesste sonst dagegen gewinnen. */
.lig-controls { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; }
.lig-controls .lig-size-slot,
.lig-controls .lig-generate { grid-column: 1 / -1; }
.lig-controls .lig-model-pick { grid-column: 2 / -1; min-width: 0; }
.lig-controls .lig-steps,
.lig-controls .lig-cfg,
.lig-controls .lig-denoise { width: 100%; min-width: 0; }
.lig-controls .lig-seed { justify-self: start; }
.lig-model-info { color: var(--text-muted); font-size: var(--font-ui-small); }
/* Ohne diese Regel unterscheidet sich ein deaktivierter mod-cta-Button optisch kaum vom
   aktiven (nur der Cursor ändert sich) — wirkt wie ein Bug statt wie "nichts zu tun".
   Deckkraft + Graustufen machen deutlich, dass der Button gerade keine Aktion ist. */
.lig-generate:disabled { opacity: 0.4; filter: grayscale(100%); cursor: not-allowed; }
.lig-empty { color: var(--text-faint); padding: var(--size-4-4); text-align: center; display: flex; flex-direction: column; gap: var(--size-4-2); align-items: center; }
.lig-card { background: var(--background-secondary); border: 1px solid var(--background-modifier-border); border-radius: var(--radius-m); padding: var(--size-4-2); display: flex; flex-direction: column; gap: var(--size-4-2); }
.lig-image { max-width: 100%; border-radius: var(--radius-s); }
.lig-status { border-top: 1px solid var(--background-modifier-border); padding-top: var(--size-4-2); font-size: var(--font-ui-smaller); color: var(--text-muted); }
.lig-status-icon.is-ok { color: var(--text-success); }
.lig-status-icon.is-error { color: var(--text-error); }
.lig-status-icon.is-checking { color: var(--text-muted); }
.lig-status-icon.is-checking svg { animation: lig-spin 1.5s linear infinite; }
@keyframes lig-spin { to { transform: rotate(360deg); } }
.lig-hist-row:focus-visible, .lig-hist-group:focus-visible, .lig-hist-var:focus-visible { outline: 2px solid var(--interactive-accent); outline-offset: -2px; }
.lig-hist-row:focus-visible, .lig-hist-group:focus-visible, .lig-hist-var:focus-visible { outline: 2px solid var(--interactive-accent); outline-offset: -2px; }
`;

/** Zwischen HUB_CSS und CROP_MODAL_CSS: Vorlagen-Zeile, Stil-Chips, Verlauf, Modell-Dropdown. */
export const LOCAL_IMAGE_GENERATOR_PANEL_CSS = `
/* Vorlagen-Zeile (img2img, 0.8). Steht bewusst VOR .is-hidden: die Aus-Schaltung traegt nur
   eine Klasse und verloere gegen jede spaetere Ein-Klassen-Regel, die display setzt. */
.lig-init-row {
  align-items: center;
  gap: var(--size-4-2);
}

.lig-init-thumb {
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: var(--radius-s);
  border: 1px solid var(--background-modifier-border);
}

.lig-init-path {
  flex: 1;
  /* Nicht 0: neben den Knöpfen würde der Text sonst auf ein Zeichen gequetscht, statt dass die Zeile umbricht. */
  min-width: 8em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-muted);
  font-size: var(--font-ui-smaller);
}

.lig-chips { gap: var(--size-4-1); }
.lig-chip { padding: var(--size-2-1) var(--size-4-2); border-radius: var(--radius-l); font-size: var(--font-ui-smaller); background: var(--background-modifier-hover); color: var(--text-muted); border: 1px solid transparent; cursor: pointer; }
.lig-chip:hover { color: var(--text-normal); }
.lig-chip.is-active { background: var(--interactive-accent); color: var(--text-on-accent); border-color: var(--interactive-accent); }
.lig-prompt-row { display: flex; align-items: flex-start; gap: var(--size-4-1); }
.lig-prompt-row .lig-prompt { flex: 1 1 auto; }

/* History-Tab: Kopf (Umschalter + Clear), Zeilen, Gruppen */
.lig-hist-head { display: flex; align-items: center; gap: 8px; padding: 8px; }
.lig-hist-seg { display: flex; border: 1px solid var(--background-modifier-border); border-radius: var(--radius-s); overflow: hidden; }
.lig-hist-seg button { padding: 3px 10px; background: none; border: none; cursor: pointer; color: var(--text-muted); font-size: var(--font-smaller); }
.lig-hist-seg button.is-active { background: var(--background-modifier-hover); color: var(--text-normal); }
.lig-hist-clear { margin-left: auto; font-size: var(--font-smaller); color: var(--text-muted); background: none; border: none; cursor: pointer; }
.lig-hist-row, .lig-hist-var { border-top: 1px solid var(--background-modifier-border); padding: 7px 9px; cursor: pointer; }
.lig-hist-row:hover, .lig-hist-var:hover { background: var(--background-modifier-hover); }
.lig-hist-var { padding-left: 22px; }
.lig-hist-prompt { line-height: 1.25; margin-bottom: 3px; }
.lig-hist-meta { display: flex; align-items: center; font-size: var(--font-smaller); color: var(--text-muted); }
.lig-hist-meta .clickable-icon { margin-left: auto; }
.lig-hist-group { display: flex; align-items: center; gap: 6px; padding: 6px 9px; border-top: 1px solid var(--background-modifier-border); font-weight: 600; cursor: pointer; }
.lig-hist-group .lig-hist-count { font-weight: 400; color: var(--text-muted); font-size: var(--font-smaller); }
.lig-hist-chevron { display: inline-flex; color: var(--text-muted); }
.lig-hist-empty { padding: 16px 9px; color: var(--text-muted); }

/* Modell-Dropdown im Panel (Task 12, Spec 0.9 §6.2) — nur sichtbar mit showModelPicker UND
   mehr als einem geladenen Modell (vm.controls.modelPicker). Muss ÜBER .is-hidden stehen,
   sonst gewinnt diese Regel gegen die Aus-Schaltung (s. u.). */
.lig-model-pick { flex: 0 0 auto; }
`;

/** Zwischen SEGMENTED_CONTROL_CSS und STATUS_INDICATOR_CSS: Aufgaben-Schalter, Workflow-Wahl, Dateiliste. */
export const LOCAL_IMAGE_GENERATOR_COMFY_CSS = `
/* ComfyUI: Aufgaben-Schalter und Workflow-Wahl ueber dem Prompt, Dateiliste in den Einstellungen. */
.lig-mask-thumb { object-fit: contain; }
.lig-references { display: flex; flex-direction: column; gap: var(--size-4-2); }
.lig-comfy-only { white-space: normal; }
.lig-comfy-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--size-4-2); }
.lig-comfy-task { max-width: 100%; }
/* Sieben Aufgaben passen in eine schmale Seitenleiste nur umgebrochen. */
.lig-comfy-task .okit-segmented { flex-wrap: wrap; }
.lig-comfy-choice { display: flex; flex: 1 1 14em; min-width: 0; align-items: center; gap: var(--size-4-2); }
.lig-comfy-workflow { flex: 1 1 10em; min-width: 0; }
.lig-negative-row { flex-wrap: wrap; }
.lig-negative-row .lig-prompt { flex: 1 1 10em; width: auto; }
.lig-negative-hint { flex: 1 0 100%; }
.lig-workflow-list { margin: var(--size-2-2) 0 0; padding-inline-start: var(--size-4-5); font-size: var(--font-ui-small); }
.lig-workflow-role { color: var(--text-muted); }
`;

/** Am Ende des Stylesheets, hinter MODEL_ROW_CSS: die Aus-Schaltung gewinnt nur als letzte Regel. */
export const LOCAL_IMAGE_GENERATOR_HIDDEN_CSS = `
/* ── Zuletzt, und das ist der Punkt ──────────────────────────────────────────
   .is-hidden ist die Aus-Schaltung fuer jede Zeile, die ein Backend nicht kann
   (Negativ-Prompt, CFG, Groesse — die Keine-Attrappen-Linie). Sie traegt nur eine
   Klasse, kollidiert also mit jeder anderen Ein-Klassen-Regel, die display setzt,
   und bei gleicher Spezifitaet gewinnt die spaetere im Stylesheet.

   Genau das war passiert: .lig-prompt-row { display: flex } steht seit 2914aba
   (Prompt-Historie) weiter unten als das damalige .is-hidden — die Negativ-Zeile
   blieb im builtin-Modus sichtbar, obwohl das Panel sie korrekt als versteckt
   markierte. CFG und Groesse funktionierten, weil deren Elemente keine eigene
   display-Regel haben; der Fehler traf also genau eine Zeile und sah nach einer
   Design-Entscheidung aus. Gefunden hat ihn am 2026-08-21 ein README-Screenshot,
   nicht ein Test.

   Am Dateiende gewinnt die Regel gegen alles davor. Wer hier etwas anhaengt, haengt
   es DARUEBER an — oder gibt der neuen Regel eine hoehere Spezifitaet. */
.is-hidden { display: none; }
`;
