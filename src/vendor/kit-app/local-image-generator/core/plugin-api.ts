// vendored from obsidian-kit@0.168.0, src/apps/local-image-generator/core/plugin-api.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Provider-API v1 — der Vertrag, den dieses
// Plugin anderen Obsidian-Plugins als `app.plugins.plugins["local-image-generator"].api`
// anbietet. Pure Fassade ueber injizierte Abhaengigkeiten (Muster: vault-rag/src/plugin_api.ts,
// LocalEngineDeps) — testbar ohne Obsidian, keine eigene Entscheidung ausser Uebersetzung.
import { backendCapabilities, toBackendContext, type SizeOption } from "./generation";
import type { BuiltinModelId } from "./model-manifest";
import type { HardenInput } from "./params";
import type { Crop } from "../../../kit/crop";
import type { GenParams } from "./viewmodel";
import type { EngineChoice } from "./settings";
import type { ExtendedWorkflow } from "../../../kit/comfy-extra";
import {
  IMAGE_GEN_PROVIDER_API_VERSION,
  type GenerateImageOptions,
  type ImageGenProviderApi,
  type ImageGenProviderError,
  type ImageGenProviderErrorCode,
} from "../../../kit/image-gen-provider";
import type { ComfyTask } from "./generation";

export const IMAGE_GENERATION_API_VERSION = 1;

/** Erwartbare Zustände. Eigener Union, weil `status()` denselben Satz meldet wie
 *  `generate()` — nur `failed` fehlt dort, das entsteht erst beim Rechnen. */
export type ApiFailure =
  | "busy"
  | "not-configured"        // Server-Modus ohne Endpunkt
  | "unreachable"           // Endpunkt gesetzt, Server antwortet nicht oder der Manager liefert ihn gerade nicht: `recheck()` fragt neu
  | "model-not-downloaded"  // builtin-Modus, Assets fehlen — wir laden NICHT nach
  | "no-gpu";

/** Nur `prompt` ist Pflicht. Alles Fehlende kommt aus den Einstellungen des Nutzers. */
export interface ApiRequest {
  prompt: string;
  negativePrompt?: string;
  width?: number; height?: number;
  steps?: number; cfg?: number;
  /** Fehlt der Seed, wird gewuerfelt — wie „Reroll" im Panel. Der verwendete Wert steht
   *  danach in `ApiParams.seed`, damit ein Konsument das Ergebnis reproduzieren kann. */
  seed?: number;
  /** Vorlage fuer img2img: Base64-PNG **ohne** `data:`-Praefix. Fehlt es, ist der Lauf
   *  txt2img. Seit 0.11 in BEIDEN Modi wirksam — `capabilities.initImage` sagt vorher, ob
   *  das aktuelle Backend es ueberhaupt anbietet. */
  initImage?: string;
  /** Bildbereich der Vorlage, der gerechnet werden soll: `{ x, y, w, h }` normalisiert auf [0,1]
   *  relativ zur Originalgroesse, quadratisch in Bildpunkten (`w * breite === h * hoehe`). Ohne
   *  `initImage` oder bei ungueltigen Werten ohne Wirkung (zurueck kommt `null`). Fehlt es, gilt
   *  das bisherige Verhalten: builtin rechnet das zentrierte Quadrat, der Server bekommt das
   *  Bild unveraendert. **Mit** Ausschnitt schneidet das Plugin vor und schickt dem Server nur
   *  diesen Bereich. */
  initCrop?: Crop;
  /** Bricht den Lauf ab. Ergebnis ist dann `{ ok: false, reason: "aborted" }`.
   *
   *  ⚠️ **Was „abbrechen" heisst, haengt am Modus — und das ist eine Zusage, keine
   *  Ungenauigkeit.** Im **builtin**-Modus ist es ein echter Abbruch: die Diffusionsschleife
   *  prueft zwischen zwei Schritten und hoert auf zu rechnen. Im **server**- und
   *  **comfy**-Modus bricht `signal` nur die WARTEZEIT ab — der Server rechnet sein Bild
   *  fertig, wir sehen es nur nicht mehr an. `requestUrl` (Obsidian) kennt weder Abort noch
   *  Timeout, es gibt also gar keinen Weg, einen laufenden HTTP-Aufruf zurueckzunehmen.
   *
   *  Das steht hier so ausdruecklich, weil die Alternative eine Attrappe waere: ein Feld,
   *  das in einem Modus echt und im anderen kosmetisch ist, muss den Unterschied im Vertrag
   *  tragen — sonst baut ein Konsument einen „Stop"-Knopf, der die Serverlast nicht senkt,
   *  und wundert sich ueber die GPU-Auslastung. Praktische Folge fuer einen Deck-Durchlauf:
   *  nach einem Abbruch im Server-Modus laeuft das begonnene Bild noch, das NAECHSTE
   *  startet aber nicht mehr. */
  signal?: AbortSignal;
  /** Wie stark die Vorlage geaendert werden darf, 0..1 (A1111: `denoising_strength`).
   *  Ohne `initImage` ohne Wirkung. Fehlt es, gilt 0.75.
   *
   *  **Seit 0.12 kontinuierlich in BEIDEN Modi.** Bis 0.11 quantisierte die Haertung im
   *  builtin-Modus auf ein Steps-Raster {1/steps … 1} — eine angefragte 0.65 kam als 0.75
   *  zurueck. Die eingebaute Engine interpoliert ihren Einstiegspunkt jetzt zwischen zwei
   *  Rauschstufen, der Wert wird also unveraendert uebernommen (nur auf [0,1] geklemmt).
   *  Massgeblich bleibt trotzdem der Wert in den zurueckgegebenen `ApiParams.denoising`,
   *  nicht die Eingabe hier.
   *
   *  `denoising: 0` heisst „Vorlage unveraendert": der builtin-Lauf ueberspringt die
   *  Diffusion und dekodiert das Vorlagen-Latent direkt — das Ergebnis ist die Vorlage nach
   *  einem VAE-Roundtrip, nicht ein Bild mit Restrauschen. */
  denoising?: number;
  /** `pct` ist null, wenn das Backend keinen Fortschritt liefert (Draw Things kennt
   *  /sdapi/v1/progress nicht). Die Phase kommt trotzdem — ein builtin-Lauf steht
   *  minutenlang in "loading-model", und ein Konsument ohne dieses Signal zeigt einen
   *  Hänger statt einer Ladephase. */
  onProgress?: (pct: number | null, phase: "loading-model" | "generating") => void;
  /** Seit dem Workflow-Ordner: `"edit"` bearbeitet `initImage` nach der Anweisung in `prompt` (nur im comfy-Modus mit
   *  einem Bearbeiten-Workflow, s. `capabilities.edit`; benutzt den im Panel gewaehlten Workflow). Ohne `initImage` oder
   *  ohne die Faehigkeit kommt `unsupported`. Groesse, Negativ-Prompt, CFG und Denoise sind dann ohne Wirkung (zurueck
   *  kommen die gemessene Groesse, `""`, `null`, `null`). Fehlt das Feld, gilt `"generate"`. Additiv, `apiVersion` bleibt 1. */
  task?: "generate" | "edit";
}

/** Was TATSÄCHLICH gerechnet wurde — nicht, was angefragt war. Der builtin-Modus
 *  überschreibt still (cfg 1, 512 px, kein Negativ-Prompt); wer das nicht zurückbekommt,
 *  schreibt falsche Metadaten in seine eigene Notiz. */
export interface ApiParams {
  prompt: string; negativePrompt: string;
  width: number; height: number;
  steps: number; seed: number;
  /** `null` heisst: **das Plugin hat den Wert nicht bestimmt** — im comfy-Modus rechnet der
   *  Workflow des Nutzers mit seinem eigenen CFG, und `patchWorkflow` fasst das Feld nicht
   *  an. Eine Zahl waere dort eine Falschaussage: ein Konsument schriebe sie in seine eigene
   *  Notiz, und der Wert galt nie.
   *
   *  **`apiVersion` bleibt trotzdem 1.** Zwei Gruende: gemessen liest kein Konsument im
   *  Workspace dieses Feld (vier Repos geprueft), und der Vertrag beschreibt `ApiParams`
   *  ausdruecklich als „was die Haertung still ueberschrieben hat" — im comfy-Modus hat sie
   *  nichts ueberschrieben, `null` ist also die vertragstreue Antwort und keine neue Semantik.
   *  Dieselbe additive Logik wie bei `engine: "comfy"` und `recheck()` in 0.10.0. */
  cfg: number | null;
  model: string;      // im Server-Modus wählt ihn der Server, wir melden ihn nur
  created: string;    // lokale Zeit ohne Offset, wie in den Ergebnis-Notizen
  /** Nicht-null ⇔ es wurde von einer Vorlage aus weitergerechnet (img2img). Der Konsument
   *  hat das Bild selbst geschickt, bekommt es also nicht zurueck — wohl aber die Staerke,
   *  mit der es geaendert wurde, sonst schreibt er falsche Metadaten in seine Notiz. */
  denoising: number | null;
  /** Der gerechnete Bildbereich der Vorlage, normalisiert auf [0,1] (`ApiRequest.initCrop`).
   *  `null`: kein Ausschnitt gewaehlt (builtin rechnet zentriert, der Server entscheidet selbst)
   *  oder kein img2img. Additiv, `apiVersion` bleibt 1: ein Konsument, der es nicht liest,
   *  merkt nichts. */
  initCrop: Crop | null;
  /** Bearbeiten (`edit`) oder eine Vorlage, die ein ComfyUI-Workflow weitergerechnet hat (`img2img`). Additiv: ein
   *  Erzeugen-Ergebnis traegt das Feld nicht. */
  task?: "edit" | "img2img";
  /** Dateiname des ComfyUI-Workflows (nur im comfy-Modus). */
  workflow?: string;
}

/** Was ein Hochskalieren liefert — bewusst kein `ApiParams`: es hat kein Rezept (Prompt, Seed, Steps), und diese
 *  Felder mit Nullen zu fuellen, behauptete etwas, das nicht stattgefunden hat. `width`/`height` sind gemessen. */
export interface ApiUpscaleParams {
  task: "upscale";
  workflow: string;
  width: number;
  height: number;
  /** Lokale Zeit ohne Offset, wie `ApiParams.created`. */
  created: string;
}

export interface ApiImage { base64: string; params: ApiParams }   // PNG ohne data:-Präfix

/** Ergebnis eines Hochskalierens — eigener Typ, damit `ApiImage.params` fuer bestehende Konsumenten `ApiParams` bleibt. */
export interface ApiUpscaleImage { base64: string; params: ApiUpscaleParams }

export type ApiResult =
  | { ok: true; image: ApiImage }
  | { ok: false; reason: ApiFailure }
  | { ok: false; reason: "failed"; message: string }   // rohe Backend-Meldung, unübersetzt
  /** Der Aufrufer hat ueber `ApiRequest.signal` abgebrochen. BEWUSST kein Wert in
   *  `ApiFailure`: den Union teilt sich `generate()` mit `status()`, und ein Status kann
   *  nicht „abgebrochen" sein — dieselbe Trennung wie bei `failed`. Ein Konsument, der
   *  `signal` nicht setzt, bekommt diesen Wert nie, die Erweiterung ist fuer ihn also
   *  unsichtbar (`apiVersion` bleibt 1, additiv wie `recheck()` in 0.10.0). */
  | { ok: false; reason: "aborted" }
  /** Die Aufgabe geht im aktuellen Modus nicht (`task: "edit"` ausserhalb von comfy, ohne Bearbeiten-Workflow oder ohne
   *  `initImage`). Wie `aborted` bewusst kein Wert in `ApiFailure`: ein Status kann nicht „nicht unterstuetzt“ sein. */
  | { ok: false; reason: "unsupported" };

/** Ergebnis von `upscale()`. */
export type ApiUpscaleResult =
  | { ok: true; image: ApiUpscaleImage }
  | { ok: false; reason: ApiFailure }
  | { ok: false; reason: "failed"; message: string }
  | { ok: false; reason: "aborted" }
  | { ok: false; reason: "unsupported" };

/** Ein Stil-Baustein des Nutzers (`StylePreset` der Einstellungen) — `suffix` wird an den Prompt gehaengt. */
export interface ImageStylePreset { id: string; label: string; suffix: string }

export interface ApiStatus {
  apiVersion: number;
  /** Deskriptiv, keine Steuerung — ein Konsument liest `capabilities` und `ready`/`reason`,
   *  nicht dieses Feld (gemessen: derzeit kein Konsument im Workspace liest es ueberhaupt).
   *  Deshalb bleibt `apiVersion` bei der Erweiterung um "comfy"/"playground" auf 1: ein
   *  falscher Modus-Name waere eine Falschaussage ueber das laufende Backend
   *  (Keine-Attrappen-Linie), und ein Versions-Sprung zwaenge Konsumenten zu einer Pruefung,
   *  fuer die sich nichts aendert — dieselbe additive Logik wie bei `recheck()` in 0.10.0. */
  engine: "builtin" | "server" | "comfy" | "playground";
  /** Synchron und netzfrei. Sagt NICHTS über die aktuelle Erreichbarkeit eines Servers —
   *  das ginge nur mit einem Netzaufruf, und `status()` macht keinen. Im Server-Modus
   *  spiegelt es den zuletzt ermittelten Zustand. */
  ready: boolean;
  reason: ApiFailure | null;
  /** Was das Backend WIRKLICH kann. Ohne dieses Feld baut ein Konsument im builtin-Modus
   *  einen CFG-Regler, der nichts tut — genau die Attrappe, die dieses Plugin bei sich
   *  selbst verboten hat (Keine-Attrappen-Linie, bewacht von Smoke-Punkt 17). */
  /** Die Stil-Presets des Nutzers (Einstellungen → Stil-Bausteine), damit ein Konsument sie anbieten kann, statt eine zweite Liste zu pflegen.
   *  **Zusage: die Liste ist nutzerpflegbar und darf sich zwischen zwei Aufrufen aendern** (anlegen, aendern, loeschen) — ein Konsument liest sie
   *  bei jedem Bedarf neu und merkt sich hoechstens die `id`; eine gemerkte `id` kann inzwischen fehlen. Anders als `capabilities` beschreibt sie
   *  nichts, was das Backend strukturell kann. Eine Kopie: der Konsument kann die Einstellungen darueber nicht veraendern. Optional im Typ, weil
   *  aeltere Staende des Plugins das Feld nicht tragen (additiv, `apiVersion` bleibt 1 wie bei `recheck()` in 0.10.0). */
  presets?: readonly ImageStylePreset[];
  capabilities: {
    /** Im comfy-Modus `false`, wenn der Erzeugen-Workflow keinen eigenen Negativ-Text-Knoten hat; ein mitgegebener Negativ-Prompt ist dann ohne Wirkung. */
    negativePrompt: boolean;
    cfg: boolean;
    maxSteps: number;
    fixedSize: { width: number; height: number } | null;
    /** Kann dieses Backend von einer Vorlage aus weiterrechnen (img2img)? */
    initImage: boolean;
    /** Die Groessen, aus denen ueberhaupt gewaehlt werden darf. `null` = freie Wahl
     *  (Server-Modus). Im builtin-Modus die `sizes`-Liste des AKTIVEN Modells — bei SD-Turbo
     *  ein Eintrag (deckt sich mit `fixedSize`), bei SDXL-Turbo zwei (`fixedSize` ist dann
     *  null, weil keine der beiden Größen allein die Zusage traegt). */
    sizes: readonly SizeOption[] | null;
    /** Kann das Backend ein Bild per Anweisung bearbeiten (`generate({ task: "edit" })`)? Nur im comfy-Modus mit einem
     *  Bearbeiten-Workflow im Workflow-Ordner. Optional im Typ, weil aeltere Plugin-Staende das Feld nicht tragen. */
    edit?: boolean;
    /** Kann es hochskalieren (`upscale()`)? Nur im comfy-Modus mit einem Hochskalieren-Workflow. */
    upscale?: boolean;
  };
}
// Konkret (builtin haengt vom AKTIVEN Modell ab, deps.builtinModel()):
//   sd-turbo   → { negativePrompt: false, cfg: false, maxSteps: 8,
//                  fixedSize: { width: 512, height: 512 }, sizes: [512x512] }
//   sdxl-turbo → { negativePrompt: false, cfg: false, maxSteps: 8,
//                  fixedSize: null, sizes: [512x512, 1024x1024] }
//   server     → { negativePrompt: true, cfg: true, maxSteps: STEPS.max (50),
//                  fixedSize: null, sizes: null }
// Die Werte stammen aus denselben Konstanten, die das Panel benutzt (core/generation.ts,
// core/model-manifest.ts) — nicht aus einer zweiten Liste, die auseinanderlaufen kann.

export type ApiSaveResult =
  | { ok: true; imagePath: string; notePath: string | null }
  | { ok: false; reason: "write-failed"; message: string };

/** Zusaetzlich zum eigenen Vertrag (`apiVersion`/`status`/`generate`/`save`/`recheck`) traegt
 *  das Objekt den gevendorten Kit-Vertrag `image-gen-provider` — additiv, kein Ersatz
 *  (Entscheidung Master Welle 13): bestehende Fremdkonsumenten der reichen API sehen keine
 *  Aenderung, ein neuer Konsument kann stattdessen `isImageGenProviderApi(api)` pruefen und
 *  bekommt die einfache, backend-uebergreifende Form `generateImage(prompt, opts)`. */
export interface ImageGenerationApi extends ImageGenProviderApi {
  readonly apiVersion: number;
  status(): ApiStatus;
  /** Ermittelt die Bereitschaft NEU und liefert den frischen Stand — das Gegenstueck zu
   *  `status()`, das per Vertrag netzfrei und synchron ist und deshalb einen veralteten
   *  Serverzustand nicht heilen kann. */
  recheck(): Promise<ApiStatus>;
  generate(req: ApiRequest): Promise<ApiResult>;
  /** Ein Bild (Base64, PNG/JPEG/WebP) hochskalieren — nur im comfy-Modus mit einem Hochskalieren-Workflow, sonst
   *  `unsupported`. `signal` beendet wie im comfy-Modus von `generate` nur die Wartezeit. */
  upscale(req: { image: string; signal?: AbortSignal }): Promise<ApiUpscaleResult>;
  /** Legt das Ergebnis nach den Ausgabeziel-Einstellungen des Nutzers ab (Ordner,
   *  Dateiname, Kollisions-Dedup, optional Ergebnis-Notiz). Der EINZIGE Vault-Write
   *  des Vertrags. */
  save(
    image: ApiImage | ApiUpscaleImage,
    /** `createNote` fehlt → es gilt die Nutzer-Einstellung (`settings.createMode === "note"`).
     *  Ein Konsument, der die Wahl des Nutzers respektieren will, laesst das Feld weg. */
    opts?: { createNote?: boolean },
  ): Promise<ApiSaveResult>;
}

/** Was die Fassade vom Wirt braucht. Alles injiziert, damit der Vertrag ohne Obsidian
 *  testbar ist (Muster: LocalEngineDeps). */
export interface ApiDeps {
  getMode(): EngineChoice;
  /** Die Stil-Presets des Nutzers (`settings.presets`). Pflicht, nicht optional: ein optionales Feld waere wieder ein stiller Default. */
  presets(): readonly ImageStylePreset[];
  /** Welches eingebaute Modell aktiv ist (`settings.builtinModel`) — `backendCapabilities`
   *  braucht es, um zwischen SD-Turbos einer Größe und SDXL-Turbos zweien zu unterscheiden.
   *  Im Server-Modus ungenutzt (der Server waehlt selbst). */
  builtinModel(): BuiltinModelId;
  /** Der aktive ComfyUI-Workflow einer Rolle (die im Panel gewaehlte Datei, sonst die erste gueltige), oder null ohne
   *  brauchbaren — `backendCapabilities` braucht ihn im comfy-Modus. Pflicht, nicht optional (wie `builtinModel` oben):
   *  ein optionales Feld waere wieder ein stiller Default. */
  comfyWorkflow(role: ComfyTask): ExtendedWorkflow | null;
  /** Netzfreie Bereitschaft. `main.ts` leitet sie aus state.engine/state.server ab —
   *  status() macht selbst KEINEN Netzaufruf.
   *  Als Union, nicht als flaches Objekt: `{ ready: false }` OHNE Grund waere ein Zustand,
   *  ueber den status() und generate() verschieden urteilen muessten — der Typ macht ihn
   *  gar nicht erst konstruierbar. */
  readiness(role?: ComfyTask): { ready: true } | { ready: false; reason: ApiFailure };
  /** EIN Netzaufruf, der den Serverzustand neu ermittelt. Wirft nicht — ein nicht
   *  erreichbarer Server ist ein Ergebnis, keine Ausnahme; `recheck()` liest den neuen
   *  Stand danach ueber `readiness()`, nicht aus dem Rueckgabewert. */
  recheckServer(): Promise<void>;
  isBusy(): boolean;
  /** `task` waehlt die Haertung der ComfyUI-Aufgabe (Default Erzeugen). */
  harden(input: HardenInput, task?: "txt2img" | "edit" | "upscale" | "img2img"): GenParams;
  /** Rechnet. Wirft nicht — Fehlschlaege kommen als message zurueck, damit der Vertrag
   *  erwartbare Zustaende als Werte fuehrt statt als Ausnahmen. */
  run(
    params: GenParams,
    onProgress?: ApiRequest["onProgress"],
    /** Die BYTES der Vorlage — bewusst ein eigener Parameter statt eines Feldes in
     *  `params`: das Rezept traegt nur die Herkunft, nie das Bild. */
    initImageData?: string | null,
    /** Durchgereicht aus `ApiRequest.signal`. Der Wirt gibt es an das Backend weiter; was
     *  ein Abbruch dort bewirkt, haengt am Modus (s. `ApiRequest.signal`). */
    signal?: AbortSignal,
    /** ComfyUI-Aufgabe, wenn es kein Erzeugen ist — der Wirt rechnet dann mit dem gewaehlten Workflow der Rolle. */
    job?: "edit" | "upscale" | "img2img",
  ): Promise<{ ok: true; base64: string; width?: number; height?: number } | { ok: false; message: string }>;
  save(image: ApiImage | ApiUpscaleImage, createNote: boolean): Promise<ApiSaveResult>;
  /** Voreinstellung des Nutzers (settings.createMode === "note"). */
  defaultCreateNote(): boolean;
  /** Schreibt roh in einen VOM AUFRUFER benannten Ordner — anders als `save()`, das immer
   *  `settings.outputFolder` (die Einstellung DIESES Nutzers) verwendet. Der Kit-Vertrag
   *  `image-gen-provider` gibt dem Konsumenten einen eigenen Zielordner vor (`targetFolder`);
   *  ein Fremdplugin wie Koda soll seine Bilder nicht in den lig-eigenen Ordner des Nutzers
   *  mischen. Legt den Ordner an, wenn er fehlt; dedupt Kollisionen wie `save()`. */
  saveToFolder(folder: string, params: GenParams, base64: string): Promise<string | { ok: false; message: string }>;
}

/** Interner GenParams → Vertrags-ApiParams. Bewusst eine Uebersetzung statt derselben
 *  Form: `date` heisst im Vertrag `created`, und der Vertrag darf nicht mitwandern,
 *  wenn wir intern umbenennen. */
function toApiParams(g: GenParams): ApiParams {
  // `initImage` faellt hier heraus wie `date` umbenannt wird — und aus demselben Grund: der
  // Vertrag ist nicht die interne Form. Intern ist es ein VAULT-PFAD, im Vertrag heisst
  // `initImage` die Base64-Vorlage des Konsumenten (ApiRequest). Beides unter einem Namen
  // zurueckzugeben, waere ein Feld mit zwei Bedeutungen; bei einem API-Lauf ist der Pfad
  // ohnehin immer null.
  const { date, initImage: _pfad, task, workflow, ...rest } = g;
  return {
    ...rest,
    created: date,
    ...(task === "edit" || task === "img2img" ? { task } : {}),
    ...(workflow !== undefined ? { workflow } : {}),
  };
}

/** Die Groesse gehoert dem Bild: hat der Lauf sie gemessen (ComfyUI, PNG-Kopf), gilt sie statt der gewuenschten. */
function measured(params: GenParams, out: { width?: number; height?: number }): GenParams {
  return out.width !== undefined && out.height !== undefined ? { ...params, width: out.width, height: out.height } : params;
}

/** `save()` formt aus den uebergebenen Params einen VAULT-PFAD: `buildImageFilename`
 *  interpoliert `created` und `seed` direkt in den Dateinamen. Der Vertrag sagt zwar "gib
 *  zurueck, was generate() geliefert hat", aber ein Konsument kann dazwischen alles
 *  veraendern — und TypeScript schuetzt keinen JS-Aufrufer. Ohne diese Pruefung entsteht aus
 *  einem kaputten `created` die Datei `lig-NaNNaNNaN-NaNNaNNaN-s7.png`, und ein `seed`, der
 *  zur Laufzeit kein number ist, formt den Pfad frei mit. Das ist KEINE Rechteausweitung
 *  (wer die API rufen kann, kann auch app.vault) — es haelt nur einen buggy Nachbarn davon
 *  ab, einen Pfad zu formen, den niemand gemeint hat. Rueckgabe: Grund, oder null wenn ok. */
function unusableParams(p: ApiParams | ApiUpscaleParams | undefined | null): string | null {
  if (p === undefined || p === null) return "image.params is missing";
  // Ein Hochskalieren hat keinen Seed — sein Dateiname kommt aus der Quelle bzw. dem Zeitstempel.
  if (p.task !== "upscale" && (typeof p.seed !== "number" || !Number.isFinite(p.seed))) return "params.seed must be a finite number";
  if (typeof p.created !== "string" || Number.isNaN(new Date(p.created).getTime()))
    return "params.created must be a readable timestamp";
  return null;
}

/** `ApiFailure` (dieser Vertrag) → `ImageGenProviderErrorCode` (Kit-Vertrag) — zwei Unions,
 *  die aus verschiedenen Gruenden entstanden sind (v1 hier, die Bridge-Spec dort) und sich
 *  nicht 1:1 decken. `"timeout"`/`"refused"` gehoeren dem Kurzbefehl-Backend (die Bridge
 *  selbst meldet sie), keine der hiesigen `ApiFailure`-Ursachen bildet auf sie ab. */
function toProviderErrorCode(reason: ApiFailure): ImageGenProviderErrorCode {
  return reason === "busy" ? "busy" : "backend-unavailable";
}

export function createImageGenerationApi(deps: ApiDeps): ImageGenerationApi {
  // Als benannte Funktion statt als Methode, damit `recheck()` sie ohne `this` aufrufen kann:
  // ein Konsument darf `const { recheck } = api` schreiben, und dann gaebe es kein `this`.
  const readStatus = (): ApiStatus => {
      const caps = backendCapabilities(toBackendContext(deps.getMode(), deps.builtinModel(), { task: "txt2img", workflow: deps.comfyWorkflow("txt2img") }));
      const comfy = deps.getMode() === "comfy";
      const r = deps.readiness();
      // busy schlaegt jede andere Bereitschaft: das Backend mag geladen sein, aber es
      // rechnet gerade — ein Konsument, der jetzt anfragt, bekaeme eine Absage.
      const busy = deps.isBusy();
      return {
        apiVersion: IMAGE_GENERATION_API_VERSION,
        engine: deps.getMode(),
        ready: r.ready && !busy,
        reason: busy ? "busy" : r.ready ? null : r.reason,
        presets: deps.presets().map((p) => ({ id: p.id, label: p.label, suffix: p.suffix })),
        capabilities: {
          negativePrompt: caps.negativePrompt,
          cfg: caps.cfg,
          maxSteps: caps.maxSteps,
          fixedSize: caps.fixedSize,
          // comfy: eine Vorlage nimmt `generate` an, sobald es einen img2img-Workflow gibt (sonst faellt sie still weg).
          initImage: caps.initImage || supports("img2img") !== null,
          sizes: caps.sizes,
          edit: comfy && deps.comfyWorkflow("edit") !== null,
          upscale: comfy && deps.comfyWorkflow("upscale") !== null,
        },
      };
  };

  /** Bereitschaft fuer Bearbeiten und Hochskalieren: dieselbe wie fuer Erzeugen, nur zaehlt ein fehlender
   *  Erzeugen-Workflow nicht — diese Aufgaben rechnen mit ihrem eigenen. `not-configured` heisst im comfy-Modus
   *  „kein Erzeugen-Workflow“ ODER „kein Endpunkt“; ist der Erzeugen-Workflow da, bleibt nur der Endpunkt. */
  // Bereitschaft JE ROLLE: ohne Erzeugen-Workflow ist Erzeugen nicht eingerichtet, Bearbeiten oder Hochskalieren mit
  // eigenem Workflow aber sehr wohl — und dann zaehlt wieder der Server (ein toter Server ist `unreachable`, kein `failed`).
  const readyFor = (role: "edit" | "upscale" | "img2img"): ApiFailure | null => {
    if (deps.isBusy()) return "busy";
    const r = deps.readiness(role);
    return r.ready ? null : r.reason;
  };
  const supports = (role: "edit" | "upscale" | "img2img"): string | null =>
    deps.getMode() === "comfy" ? (deps.comfyWorkflow(role)?.file ?? null) : null;

  const editImage = async (req: ApiRequest, abgebrochen: () => boolean): Promise<ApiResult> => {
    const workflow = supports("edit");
    if (workflow === null || typeof req.initImage !== "string" || req.initImage === "") return { ok: false, reason: "unsupported" };
    const notReady = readyFor("edit");
    if (notReady !== null) return { ok: false, reason: notReady };
    // Dieselbe ausdrueckliche Uebersetzung wie in `generate`: `initImage` ist hier Base64, die Haertung bekommt nur die
    // Aussage „es gibt eine Vorlage ohne benennbare Herkunft“.
    const hardened = deps.harden({ ...req, initImage: { ref: null }, initCrop: req.initCrop }, "edit");
    const params: GenParams = { ...hardened, task: "edit", workflow };
    const out = await deps.run(params, req.onProgress, req.initImage, req.signal, "edit");
    if (!out.ok) {
      if (abgebrochen()) return { ok: false, reason: "aborted" };
      return { ok: false, reason: "failed", message: out.message };
    }
    return { ok: true, image: { base64: out.base64, params: toApiParams(measured(params, out)) } };
  };

  return {
    apiVersion: IMAGE_GENERATION_API_VERSION,
    // Kit-Vertrag `image-gen-provider` (additiv, s. ImageGenerationApi-Doc-Kommentar):
    // eigenes Feld, weil `version` eine andere Zahl als `apiVersion` bedeuten KANN, sobald
    // der Kit-Vertrag einmal eine Erweiterung bekommt, die dieser reiche Vertrag nicht
    // mitmacht (oder umgekehrt) — zwei Versionsfelder fuer zwei unabhaengige Vertraege.
    version: IMAGE_GEN_PROVIDER_API_VERSION,

    status: readStatus,

    // Abstrahiert ueber ALLE VIER Backends (Auftrag E) — nie ueber die Bruecke: der Aufruf
    // geht durch dieselbe `deps.run()`/Haertung wie ein Panel-Klick, das Backend entscheidet
    // main.ts (runGeneration()), nicht diese Fassade. Negativ-Prompt/CFG/Groesse/Vorlage
    // bekommt der Aufrufer nicht angeboten — der Kit-Vertrag kennt nur `prompt` + `opts`,
    // die Haertung neutralisiert den Rest ehrlich (dieselbe Keine-Attrappen-Linie wie ueberall).
    async generateImage(prompt: string, opts: GenerateImageOptions): Promise<string | ImageGenProviderError> {
      const busy: ImageGenProviderError = { error: "busy", message: "generation already running" };
      if (deps.isBusy()) return busy;
      let r = deps.readiness();
      // Der Kit-Vertrag kennt weder `status()` noch `recheck()`: ein Server, der inzwischen wieder da ist, bliebe sonst
      // gesperrt. Beim Warten kann ein anderer Lauf begonnen haben, deshalb die Sperre noch einmal.
      if (!r.ready && r.reason === "unreachable") {
        await deps.recheckServer();
        if (deps.isBusy()) return busy;
        r = deps.readiness();
      }
      if (!r.ready) return { error: toProviderErrorCode(r.reason), message: `not ready: ${r.reason}` };
      const params = deps.harden({ prompt });
      const out = await deps.run(params);
      if (!out.ok) return { error: "failed", message: out.message };
      const saved = await deps.saveToFolder(opts.targetFolder, params, out.base64);
      if (typeof saved !== "string") return { error: "failed", message: saved.message };
      return saved;
    },

    async recheck(): Promise<ApiStatus> {
      // Server UND comfy haben einen entfernten Zustand, der sich hinter unserem Ruecken
      // aendern kann (der A1111-Endpunkt bzw. der ComfyUI-Server) — beide fragt derselbe
      // `deps.recheckServer()`-Weg ab (main.ts::checkServer() ist modusneutral). GPU und
      // Assets kennt das Plugin selbst, und `status()` liest sie ohnehin bei jedem Aufruf
      // frisch — ein „Neupruefen", das dort nichts pruefte, waere genau die Attrappe, die
      // dieses Plugin sonst weglaesst (Keine-Attrappen-Linie).
      if (deps.getMode() === "server" || deps.getMode() === "comfy") await deps.recheckServer();
      return readStatus();
    },

    async generate(req: ApiRequest): Promise<ApiResult> {
      // Als FUNKTION, nicht als `if (req.signal?.aborted === true)` zweimal hingeschrieben:
      // `aborted` ist ein veraenderliches Feld, das genau waehrend `deps.run(...)` umspringt
      // — und TypeScript weiss das nicht. Nach einer direkten Pruefung verengt es den Typ auf
      // `false | undefined` und meldet die zweite unten als „unintentional comparison"
      // (TS2367). Der Compiler haette hier also die noetige Pruefung wegargumentiert; ein
      // Aufruf ist die ehrliche Form, weil er sagt: der Wert wird NEU gelesen.
      const abgebrochen = (): boolean => req.signal?.aborted === true;
      // Vor allem anderen: ein bereits abgebrochener Auftrag darf nicht erst das Backend
      // beschaeftigen. Im builtin-Modus kostet ein gestarteter Lauf Minuten GPU-Zeit, die
      // niemand mehr abholt.
      if (abgebrochen()) return { ok: false, reason: "aborted" };
      if (req.task === "edit") return editImage(req, abgebrochen);
      if (deps.isBusy()) return { ok: false, reason: "busy" };
      // Vorlage im comfy-Modus: der img2img-Workflow rechnet, und dann zaehlt seine Bereitschaft statt der des Erzeugens.
      const redraw = typeof req.initImage === "string" && req.initImage !== "" ? supports("img2img") : null;
      const r = deps.readiness(redraw !== null ? "img2img" : "txt2img");
      if (!r.ready) return { ok: false, reason: r.reason };
      // NIE `deps.harden(req)`: `ApiRequest.initImage` ist BASE64, `HardenInput.initImage`
      // ist `{ ref }` — der bequeme Spread legte megabytegrosse Bilddaten ins Pfad-Feld und
      // schriebe sie als `init_image: [[…]]` in die Ergebnis-Notiz. Die Uebersetzung ist
      // deshalb ausdruecklich, und `{ ref: null }` sagt genau das Richtige: es gibt eine
      // Vorlage, aber keine benennbare Herkunft.
      const hardened = deps.harden({
        ...req,
        initImage: req.initImage !== undefined ? { ref: null } : undefined,
        initCrop: req.initCrop,
      }, redraw !== null ? "img2img" : "txt2img");
      // Im comfy-Modus gehoert der Workflow zum Rezept, wie im Panel: die Notiz nach `save()` nennt ihn, und ein Konsument
      // sieht, womit gerechnet wurde (die Auswahl im Panel kann sich zwischen zwei Aufrufen aendern).
      const workflow = redraw ?? (deps.getMode() === "comfy" ? deps.comfyWorkflow("txt2img")?.file : undefined);
      const params: GenParams = { ...hardened, ...(workflow !== undefined ? { workflow } : {}), ...(redraw !== null ? { task: "img2img" as const } : {}) };
      const out = redraw !== null
        ? await deps.run(params, req.onProgress, req.initImage, req.signal, "img2img")
        : await deps.run(params, req.onProgress, req.initImage ?? null, req.signal);
      if (!out.ok) {
        // Reihenfolge ist die Aussage: ein Fehlschlag WAEHREND eines abgebrochenen Laufs ist
        // ein Abbruch, kein Defekt — sonst kaeme beim Konsumenten die rohe Backend-Meldung
        // an, obwohl er selbst gestoppt hat. Geprueft wird der Zustand des Signals, nicht der
        // Meldungstext: ein Textvergleich braeche bei jeder Uebersetzung und bei jedem
        // Backend, das anders formuliert.
        if (abgebrochen()) return { ok: false, reason: "aborted" };
        return { ok: false, reason: "failed", message: out.message };
      }
      return { ok: true, image: { base64: out.base64, params: toApiParams(measured(params, out)) } };
    },

    async upscale(req: { image: string; signal?: AbortSignal }): Promise<ApiUpscaleResult> {
      const abgebrochen = (): boolean => req.signal?.aborted === true;
      if (abgebrochen()) return { ok: false, reason: "aborted" };
      const workflow = supports("upscale");
      if (workflow === null || typeof req.image !== "string" || req.image === "") return { ok: false, reason: "unsupported" };
      const notReady = readyFor("upscale");
      if (notReady !== null) return { ok: false, reason: notReady };
      // Gehaertet wird nur, damit Zeitstempel und Kontext dieselben sind wie in einem Panel-Lauf; das Rezept selbst
      // gibt es nicht und kommt nicht zurueck.
      const params: GenParams = { ...deps.harden({ prompt: "", initImage: { ref: null } }, "upscale"), task: "upscale", workflow };
      const out = await deps.run(params, undefined, req.image, req.signal, "upscale");
      if (!out.ok) {
        if (abgebrochen()) return { ok: false, reason: "aborted" };
        return { ok: false, reason: "failed", message: out.message };
      }
      return {
        ok: true,
        image: {
          base64: out.base64,
          params: { task: "upscale", workflow, width: out.width ?? params.width, height: out.height ?? params.height, created: params.date },
        },
      };
    },

    async save(image: ApiImage | ApiUpscaleImage, opts?: { createNote?: boolean }): Promise<ApiSaveResult> {
      // Vor dem Vault-Write, nicht danach: ein abgewiesener Auftrag darf keine Datei
      // hinterlassen. `write-failed` statt eines neuen Grundes — die Fehler-Union von v1
      // bleibt unveraendert, und "geschrieben wurde nichts" trifft beides.
      const bad = unusableParams(image?.params);
      if (bad !== null) return { ok: false, reason: "write-failed", message: bad };
      return deps.save(image, opts?.createNote ?? deps.defaultCreateNote());
    },
  };
}
