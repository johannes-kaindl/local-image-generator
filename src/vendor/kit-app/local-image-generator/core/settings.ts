// vendored from obsidian-kit@0.166.0, src/apps/local-image-generator/core/settings.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Plugin-Settings — pure. Leerer outputFolder = Obsidians Attachment-Logik,
// leerer noteFolder = Notiz landet neben dem Bild.

import { vaultDirname } from "../../../kit/vault-path";
import { baseName } from "../../../kit/rel-path";
import { STEPS } from "./generation";
import { isHttpsOrLoopbackUrl } from "../../../kit/loopback";
import { parseCrop, type Crop } from "../../../kit/crop";
import { DEFAULT_ASSET_BASE_URL, DEFAULT_BUILTIN_MODEL_ID, type BuiltinModelId } from "./model-manifest";
import {
  arrayOf,
  arrayThen,
  check,
  isPlainObject,
  oneOf,
  type FieldCheck,
  type SettingsSchema,
} from "../../../kit/settings_schema";
import type { EndpointChoice } from "../../../kit/endpoint-source";

export type EngineChoice = "builtin" | "server" | "comfy" | "playground";

/** Ein Stil-Baustein, der per Chip an den Prompt gehängt wird. */
export interface StylePreset {
  /** Stabil über Umbenennungen hinweg — identifiziert die Zeile im Editor. */
  id: string;
  /** Chip-Beschriftung. */
  label: string;
  /** Wird an den Prompt gehängt; darf selbst kommasepariert mehrteilig sein. */
  suffix: string;
}

/** Ein aufgezeichnetes Rezept in der Historie (volle Reproduktion). */
export interface HistoryEntry {
  prompt: string;
  /** Negativ-Prompt (A1111-kompatibel) — leerer String heißt "nicht gesetzt". */
  negativePrompt: string;
  seed: number;
  steps: number;
  /** Classifier-Free-Guidance-Wert (A1111-kompatibel). `null` heisst „vom Backend
   *  bestimmt, nicht vom Plugin" (comfy-Modus) — dieselbe Bedeutung wie in `GenParams.cfg`,
   *  und der Grund, warum `migrateHistory` unten zwischen FEHLEND (Alt-Eintrag → 7) und
   *  ausdruecklich `null` unterscheiden muss. */
  cfg: number | null;
  model: string;
  width: number;
  height: number;
  /** Lokaler ISO-8601-Stempel, beim Generier-Erfolg eingefroren (siehe isoStamp). */
  created: string;
  /** Nicht-null ⇔ der Eintrag war ein img2img-Lauf. */
  denoising: number | null;
  /** Vault-Pfad der Vorlage, nicht ihre Bytes — die Historie liegt in data.json. null heisst
   *  „keine benennbare Herkunft": txt2img, oder ein API-Lauf ohne Vault-Datei. */
  initImage: string | null;
  /** Ausschnitt der Vorlage, normalisiert (Teil des Rezepts, ohne Bilddaten). null = nicht gewaehlt. */
  initCrop: Crop | null;
  /** Nur bei einem ComfyUI-Bearbeiten-Lauf gesetzt; fehlt bei Erzeugen-Laeufen und bei allen Alt-Eintraegen.
   *  Hochskalieren kommt nicht in den Verlauf: es hat kein Rezept ausser Quelle und Workflow. */
  task?: "edit" | "inpaint" | "references" | "img2img" | "controlnet-canny";
  /** Vault-Pfade der zusätzlichen Referenzbilder; nur bei `references`. */
  references?: string[];
  /** Dateiname des ComfyUI-Workflows im Workflow-Ordner — fehlt ausserhalb des comfy-Modus und bei Alt-Eintraegen. */
  workflow?: string;
}

export interface LigSettings {
  /** Welches Backend Bilder erzeugt: die eingebaute SD-Turbo-Engine (WebGPU,
   *  Modell per Klick nachgeladen — Default, zero-setup) oder ein lokaler A1111-kompatibler
   *  Server (Draw Things, A1111, Forge, SD.Next). Bestandsnutzer mit Endpunkt landen per
   *  migrateSettings() im Server-Modus. */
  engine: EngineChoice;
  /** Basis-URL der Modell-/Runtime-Assets für den Download. Default ist das
   *  eigene HF-Repo; änderbar für Spiegel oder einen lokalen Server (GUI-Smoke). Der Cache
   *  hängt nicht an der URL (cacheKey ist hash-gebunden). */
  assetBaseUrl: string;
  outputFolder: string;
  noteFolder: string;
  /** URL des lokalen Bild-Servers (A1111-kompatibel), z. B. "http://127.0.0.1:7860". */
  endpoint: string;
  /** Startwert des Steps-Sliders (1..50) — kein Zwang, wird nicht zurückgeschrieben. */
  defaultSteps: number;
  /** Was der Create-Button tut: nur Bild (0.1-Verhalten) oder Bild + Notiz. */
  createMode: "image" | "note";
  presets: StylePreset[];
  /** MRU, neueste zuerst — volle Rezepte. Zustand, kein Regler. */
  history: HistoryEntry[];
  /** Ansicht des Historie-Tabs. */
  historyView: "recent" | "grouped";
  /** Legacy: totes Feld seit 0.5 (Thin-Client). Der Modell-Katalog wurde durch den
   *  externen Server ersetzt; kein Codepfad liest diesen Wert mehr. Das
   *  Feld bleibt, damit gespeicherte Konfigurationen ohne Migration laden. */
  selectedModel: string;
  /** Legacy: totes Feld seit 0.5 (Thin-Client). mflux lief bis 0.4 in-process;
   *  seit dem Umbau auf einen externen A1111-kompatiblen Server liest kein
   *  Codepfad diesen Wert mehr. Das Feld bleibt, damit gespeicherte Konfigurationen ohne
   *  Migration laden. */
  mfluxPath: string;
  /** Legacy: totes Feld seit 0.5 (Thin-Client). HF_HOME galt nur für den früheren
   *  in-process-mflux-Kindprozess (bis 0.4); seit dem Umbau auf einen externen
   *  A1111-kompatiblen Server liest kein Codepfad diesen Wert mehr. Das Feld
   *  bleibt, damit gespeicherte Konfigurationen ohne Migration laden. */
  modelsDir: string;
  /** Legacy: Auf-/Zu-Zustand der früher einklappbaren Settings-Sektionen. Seit deren
   *  Wegfall (2026-07-20) liest den Wert kein Codepfad mehr; das Feld bleibt, damit
   *  gespeicherte Konfigurationen ohne Migration laden. */
  sectionsCollapsed: Record<string, boolean>;
  /** Welche eingebaute Modellstufe die Engine laedt: SD-Turbo (Default,
   *  512 px, ~2,5 GB) oder SDXL-Turbo (groesser, hoehere Aufloesung). Nur relevant im
   *  builtin-Modus; bindet nicht in die Provider-API. */
  builtinModel: BuiltinModelId;
  /** Ob die Settings ueberhaupt eine Modellwahl anzeigen. Default aus:
   *  bis zur zweiten Stufe gab es keine Wahl zu treffen. */
  showModelPicker: boolean;
  /** Vault-Pfad der ComfyUI-Workflow-Datei (API-Format). Leer = keiner gesetzt; das ist
   *  eine Aussage, kein Fehler — wie bei `endpoint`. Nur der Pfad, nie das JSON: ein
   *  Workflow ist 3–15 KB und data.json wird bei jedem saveSettings() ganz geschrieben. */
  comfyWorkflowPath: string;
  /** Vault-Ordner mit den ComfyUI-Workflows (API-Format, `.json`); die Rolle jeder Datei erkennt das Plugin am Graphen.
   *  Leer = keiner gesetzt. Ersetzt `comfyWorkflowPath`, das nur noch fuer die Migration und fuer aeltere Plugin-Staende
   *  in derselben `data.json` gelesen wird. */
  comfyWorkflowFolder: string;
  /** Gewaehlte Datei je Rolle (Dateiname im Ordner). Leer oder nicht mehr vorhanden = die erste gueltige der Rolle. */
  comfyWorkflowSelection: { txt2img: string; edit: string; upscale: string; inpaint: string; references: string; img2img: string; "controlnet-canny": string };
  /** ComfyUI nach jedem Lauf die Modelle entladen lassen (`POST /free`). Der Dienst wird geteilt, deshalb Standard aus. */
  comfyFreeAfterRun: boolean;
  /** Endpunktwahl gegenüber dem LLM Endpoint Manager für den Server-Modus (Capability
   *  "image", Entscheidung Johannes 2026-09-17: zwei ROLLEN am selben Manager statt zwei
   *  Settings-Felder). Ohne installierten Manager bleibt `endpoint` die eine Wahrheit für
   *  beide Modi, wie bisher — dieses Feld greift erst, wenn ein Manager gefunden wird. */
  serverEndpointChoice: EndpointChoice;
  /** Dieselbe Rolle für den ComfyUI-Modus — die zweite Hälfte der Zwei-Rollen-Entscheidung. */
  comfyEndpointChoice: EndpointChoice;
  /** Exakter Kurzbefehl-Name für das Image-Playground-Backend (Kit `shortcuts-bridge`,
   *  Spec Baustein 5) — mobil das einzige Backend. Kein Endpunkt, kein Server: der Kurzbefehl
   *  ist die ganze Konfiguration. Zielordner nutzt bewusst `outputFolder` mit (keine eigene
   *  Zielordner-Einstellung, Auftrag Welle 13: "bestehende Attachment-Logik nutzen"). */
  playgroundShortcutName: string;
}

export const DEFAULT_PRESETS: StylePreset[] = [
  { id: "sumi-e", label: "Sumi-e", suffix: "sumi-e painting, monochrome ink" },
  { id: "watercolor", label: "Watercolor", suffix: "watercolor painting, soft washes" },
  { id: "photo", label: "Photo", suffix: "photograph, natural light, sharp focus" },
  { id: "oil", label: "Oil", suffix: "oil painting, visible brush strokes" },
];

export const DEFAULT_SETTINGS: LigSettings = {
  engine: "builtin",
  assetBaseUrl: DEFAULT_ASSET_BASE_URL,
  outputFolder: "",
  noteFolder: "",
  endpoint: "",
  defaultSteps: STEPS.default,
  createMode: "image",
  presets: DEFAULT_PRESETS,
  history: [],
  historyView: "recent",
  selectedModel: "",
  mfluxPath: "",
  modelsDir: "",
  sectionsCollapsed: {},
  // Nicht als Literal: der Default steht in model-manifest.ts, und zwei Quellen fuer
  // denselben Wert laufen beim naechsten Modellwechsel auseinander (Nachlese 0.9.0).
  builtinModel: DEFAULT_BUILTIN_MODEL_ID,
  showModelPicker: false,
  comfyWorkflowPath: "",
  comfyWorkflowFolder: "",
  comfyWorkflowSelection: { txt2img: "", edit: "", upscale: "", inpaint: "", references: "", img2img: "", "controlnet-canny": "" },
  comfyFreeAfterRun: false,
  serverEndpointChoice: {},
  comfyEndpointChoice: {},
  playgroundShortcutName: "Generate Image (Obsidian)",
};

/** Filter + Backfill der Historie — Migration 0.3→0.4 (width/height) und 0.4→0.5
 *  (negativePrompt/cfg). Bekommt aus `arrayThen` den rohen Array-Inhalt und ist selbst
 *  dafür zuständig, kaputte Einträge zu verwerfen: sie ist die einzige Stelle, die die
 *  Alt-Form kennt. Ein kaputter Eintrag kostet nicht die ganze Liste. */
function migrateHistory(raw: unknown[]): HistoryEntry[] {
  return raw
    .filter(
      (
        h,
      ): h is Omit<HistoryEntry, "width" | "height" | "negativePrompt" | "cfg" | "denoising" | "initImage" | "initCrop"> & {
        width?: unknown;
        height?: unknown;
        negativePrompt?: unknown;
        cfg?: unknown;
        denoising?: unknown;
        initImage?: unknown;
        initCrop?: unknown;
        task?: unknown;
        workflow?: unknown;
        references?: unknown;
      } =>
        isPlainObject(h) &&
        typeof h["prompt"] === "string" &&
        typeof h["seed"] === "number" &&
        typeof h["steps"] === "number" &&
        typeof h["model"] === "string" &&
        typeof h["created"] === "string",
    )
    .map(({ task, workflow, references, ...h }) => ({
      ...h,
      // Seit dem Workflow-Ordner: nur ein gueltiger Wert bleibt, ein Alt-Eintrag bekommt kein Feld (kein Default).
      ...(task === "edit" || task === "inpaint" || task === "references" || task === "img2img" || task === "controlnet-canny" ? { task: task } : {}),
      ...(Array.isArray(references) && references.every((r) => typeof r === "string") ? { references: references } : {}),
      ...(typeof workflow === "string" && workflow !== "" ? { workflow } : {}),
      // Migration 0.3→0.4: Alt-Einträge sind alle SD-Turbo-512er.
      width: typeof h.width === "number" ? h.width : 512,
      height: typeof h.height === "number" ? h.height : 512,
      // Migration 0.4→0.5: Alt-Einträge kannten weder negativePrompt noch cfg.
      negativePrompt: typeof h.negativePrompt === "string" ? h.negativePrompt : "",
      // Seit 0.13 ist `null` ein GUELTIGER cfg-Wert (comfy: „vom Backend bestimmt") und muss
      // vom FEHLENDEN Feld eines Alt-Eintrags unterschieden werden — `typeof null` ist
      // "object", ein einfaches `typeof === "number"` haette den comfy-Eintrag beim naechsten
      // Laden still auf 7 zurueckgebogen und damit genau die Zahl behauptet, die die
      // Ergebnis-Notiz bewusst weglaesst. JSON schreibt `null` als null und laesst ein
      // fehlendes Feld weg — die beiden Faelle sind also wirklich unterscheidbar.
      cfg: typeof h.cfg === "number" ? h.cfg : h.cfg === null ? null : 7,
      // Migration 0.7→0.8: img2img ist neu. null heisst „war keins" — ein Vorgabewert waere
      // eine Angabe ueber einen Lauf, der nie stattgefunden hat.
      denoising: typeof h.denoising === "number" ? h.denoising : null,
      initImage: typeof h.initImage === "string" ? h.initImage : null,
      // Seit Teil C neu: Alt-Eintraege kannten keinen Ausschnitt (= nicht gewaehlt).
      initCrop: parseCrop(h.initCrop),
    }));
}

/** 0.5 → 0.6: das Feld `engine` ist neu. Fehlt es, bleibt ein Nutzer mit
 *  eingetragenem Endpunkt im Server-Modus — niemand verliert seine Konfiguration; alle anderen
 *  bekommen die eingebaute Engine (Zero-Setup-Default). Läuft VOR mergeSettings, sonst hätte
 *  der Default "builtin" die Entscheidung schon getroffen. Pure. */
export function migrateSettings(raw: unknown): unknown {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return raw;
  return migrateWorkflowFolder(migrateEngine(raw as Record<string, unknown>));
}

function migrateEngine(s: Record<string, unknown>): Record<string, unknown> {
  if (s["engine"] !== undefined) return s;
  const endpoint = typeof s["endpoint"] === "string" ? s["endpoint"].trim() : "";
  return { ...s, engine: endpoint !== "" ? "server" : "builtin" };
}

/** Einzelner Workflow-Pfad → Workflow-Ordner: der Ordner der Datei wird der Ordner, die Datei die Auswahl fuer
 *  Erzeugen. Greift nur, solange kein Ordner gesetzt ist. Eine Datei in der Vault-Wurzel ergibt den Ordner „/“ — ein
 *  leerer Ordner hiesse „nicht gesetzt“, Laden und Ordner-Waechter lesen „/“ als Wurzel. Der alte Pfad bleibt stehen:
 *  ein aelterer Plugin-Stand, der dieselbe `data.json` liest, rechnet damit weiter. */
function migrateWorkflowFolder(s: Record<string, unknown>): Record<string, unknown> {
  const folder = typeof s["comfyWorkflowFolder"] === "string" ? s["comfyWorkflowFolder"].trim() : "";
  const path = typeof s["comfyWorkflowPath"] === "string" ? s["comfyWorkflowPath"].trim() : "";
  if (folder !== "" || baseName(path) === "") return s;
  const sel = isPlainObject(s["comfyWorkflowSelection"]) ? s["comfyWorkflowSelection"] : {};
  return {
    ...s,
    comfyWorkflowFolder: vaultDirname(path) || "/",
    comfyWorkflowSelection: { edit: "", upscale: "", ...sel, txt2img: baseName(path) },
  };
}

/** Die Spiegel-URL der Modell-Downloads ist eine Ziel-Erlaubnis, kein Freitext: nur https oder lokales http (127.0.0.1, localhost, [::1]).
 *  Alles andere (auch ein Wert aus einer fremd geschriebenen `data.json`) fällt auf den Default zurück. Die Prüfsummen binden die Bytes
 *  ohnehin; die Grenze verhindert, dass ein Vertipper oder ein untergeschobener Wert Anfragen im Klartext in ein fremdes Netz schickt.
 *  Getrimmt; ein Schrägstrich am Ende bleibt roh (`assetUrl` normalisiert). */
const assetBaseUrlField: FieldCheck<string> = (raw, fallback) => {
  if (typeof raw !== "string") return fallback;
  const v = raw.trim();
  return isHttpsOrLoopbackUrl(v) ? v : fallback;
};

/** Feldprüfer für `validateSettings` (Kit `pure/settings_schema.ts`, Schicht 2 — geschlossene
 *  Welt). Eine handeditierte oder von einem Sync-Konflikt zerlegte `data.json` darf nicht in
 *  vier verschiedenen Renderstellen (Chips, Preset-Editor, Collapsible-Storage, Historie-Push)
 *  auf falsche Formannahmen treffen; jedes Feld fällt einzeln auf seinen Default zurück, statt
 *  das ganze Objekt zu verwerfen.
 *
 *  Zwei Aufrufstellen, beide mit diesem Schema: das Laden (`main.ts::onload`) und der
 *  Schreibpfad des Settings-Tabs (`validateSettings(D, { ...settings, [key]: value })`) —
 *  die Funktion ist idempotent.
 *
 *  **Ohne Eintrag bleiben absichtlich** `outputFolder`, `noteFolder`, `endpoint`,
 *  `selectedModel`, `mfluxPath`, `modelsDir`, `sectionsCollapsed`, `serverEndpointChoice`,
 *  `comfyEndpointChoice` und `playgroundShortcutName`: für sie leistet die
 *  generische Bauform-Prüfung gegen den Default (`""` bzw. `{}`) exakt dasselbe wie die
 *  früheren Feld-Sanitizer. Ein leerer String ist hier kein Fehler, sondern eine Aussage
 *  (leerer outputFolder = Obsidians Attachment-Logik). */
export const SETTINGS_SCHEMA: SettingsSchema<LigSettings> = {
  engine: oneOf<EngineChoice>(["builtin", "server", "comfy", "playground"]),
  assetBaseUrl: assetBaseUrlField,
  // check(...), NICHT clampIntField(1, 50): der Kombinator ist String-tolerant und trunct
  // Floats ("3" → 3, 2.5 → 2). Hier gilt ein Wert, der kein ganzzahliger Schritt im Bereich
  // ist, als kaputt und fällt auf den Default zurück (gepinnt in tests/settings.test.ts).
  defaultSteps: check<number>(
    (v) => typeof v === "number" && Number.isInteger(v) && v >= STEPS.min && v <= STEPS.max,
  ),
  createMode: oneOf<LigSettings["createMode"]>(["image", "note"]),
  presets: arrayOf<StylePreset>(
    (p) =>
      isPlainObject(p) && typeof p["id"] === "string" && typeof p["label"] === "string" && typeof p["suffix"] === "string",
  ),
  history: arrayThen<HistoryEntry>(migrateHistory),
  historyView: oneOf<LigSettings["historyView"]>(["recent", "grouped"]),
  builtinModel: oneOf<BuiltinModelId>(["sd-turbo", "sdxl-turbo"]),
  showModelPicker: check<boolean>((v) => typeof v === "boolean"),
  comfyFreeAfterRun: check<boolean>((v) => typeof v === "boolean"),
  // Die Auswahl für Inpainting und Referenzbilder ist später dazugekommen: ein Stand ohne sie bleibt gültig und bekommt leere Werte.
  comfyWorkflowSelection: (raw, fallback) => {
    if (!isPlainObject(raw)) return fallback;
    const s = raw;
    const str = (v: unknown): string => (typeof v === "string" ? v : "");
    return {
      txt2img: str(s["txt2img"]), edit: str(s["edit"]), upscale: str(s["upscale"]), inpaint: str(s["inpaint"]), references: str(s["references"]),
      img2img: str(s["img2img"]), "controlnet-canny": str(s["controlnet-canny"]),
    };
  },
};
