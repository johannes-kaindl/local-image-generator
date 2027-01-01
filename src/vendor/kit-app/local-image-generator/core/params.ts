// vendored from obsidian-kit@0.178.0, src/apps/local-image-generator/core/params.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { backendCapabilities, toBackendContext, CFG, DEFAULT_SIZE, DENOISING, workflowSize, type ComfyTask, type SizeOption } from "./generation";
import type { BuiltinModelId } from "./model-manifest";
import { isoStamp } from "./filename";
import type { EngineChoice } from "./settings";
import type { GenParams } from "./viewmodel";
import { parseCrop } from "../../../kit/crop";
import type { ExtendedWorkflow } from "../../../kit/comfy-extra";
import { clamp, clampInt } from "../../../kit/num";

/** Was ein Aufrufer wuenschen darf. Nur `prompt` ist Pflicht. */
export interface HardenInput {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  seed?: number;
  cfg?: number;
  /** Die ANWESENHEIT dieses Objekts ist das img2img-Signal, `ref` nur die Herkunft:
   *  `{ ref: "Bilder/a.png" }` kommt aus dem Panel, `{ ref: null }` von einem Fremdplugin,
   *  das Bytes ohne Vault-Datei schickt. Waere das Signal der Pfad, verlore jeder API-Lauf
   *  sein `denoising`. */
  initImage?: { ref: string | null };
  /** Ausschnitt der Vorlage, normalisiert. Ungueltiges (aus einem Fremdplugin) wird zu `null`. */
  initCrop?: unknown;
  denoising?: number;
}

export interface HardenContext {
  mode: EngineChoice;
  /** Startwert fuer Steps, wenn der Auftrag keinen nennt (settings.defaultSteps). */
  defaultSteps: number;
  /** Modellname, wie ihn das Backend meldet. Im Server-Modus waehlt ihn der Server. */
  model: string;
  /** Das AKTIVE eingebaute Modell (settings.builtinModel) — getrennt von `model` oben, weil
   *  `model` ein loser String ist (Server-Modus traegt dort einen `.safetensors`-Namen, den
   *  `backendCapabilities` nicht als BuiltinModelId lesen kann). Pflichtfeld, nicht optional:
   *  ohne diese Trennung fiel `backendCapabilities(ctx.mode)` auf ihren Default-Parameter
   *  zurueck (SD-Turbo) und ueberschrieb im builtin-Modus JEDE Groesse eines anderen Modells
   *  still auf 512x512 — SDXL-Turbos 1024x1024 kam nie im GenParams an, obwohl Panel und
   *  Settings-Tab es korrekt anboten. Im Server-Modus
   *  ungenutzt (backendCapabilities ignoriert `model`, wenn mode !== "builtin"), aber trotzdem
   *  Pflicht: ein optionales Feld waere wieder ein stiller Default gewesen. */
  builtinModel: BuiltinModelId;
  /** Aufgabe und aktiver Workflow im comfy-Modus (ausserhalb ungenutzt) — `backendCapabilities` urteilt daraus.
   *  Pflichtfeld aus demselben Grund wie `builtinModel`: ein optionales Feld waere wieder ein stiller Default. */
  comfy: { task: ComfyTask; workflow: ExtendedWorkflow | null };
  /** Wird eingefroren — die Notiz beschreibt das Bild, das man sieht. */
  now: Date;
  /** Injiziert statt Math.random(), damit die Haertung testbar bleibt. */
  randomSeed: () => number;
}

// `??` faengt nur null/undefined — ein NaN/Infinity aus einem Fremdplugin rutscht daran
// vorbei und muesste sonst als "erfolgreiches" Ergebnis weiterlaufen (Review-Befund: leere
// Schedule, gezeichnetes Nichts, JSON.stringify des Aufrufers macht daraus `null`). Deshalb
// ein eigener Finite-Guard fuer die Regler, die clampInt nicht selbst absichert (cfg, width,
// height, seed haben keine sinnvolle Ober-/Untergrenze hier, nur einen Fallback).
// Der Fallback darf auch ein Thunk sein: `ctx.randomSeed` ist ein injizierter Callback, und
// ein eifrig ausgewerteter Fallback zieht ihn bei JEDEM Aufruf — auch wenn der Auftrag einen
// brauchbaren Seed mitbringt. Heute folgenlos (eine Ziehung zu viel), aber sobald `randomSeed`
// je einen Seiteneffekt bekommt (Zaehler, PRNG-Fortschaltung), schaltet die Haertung ihn hinter
// dem Ruecken des Aufrufers weiter. Konstante Fallbacks bleiben Werte — kein Thunk-Rauschen.
function finite(value: number | undefined, fallback: number | (() => number)): number {
  if (value !== undefined && Number.isFinite(value)) return value;
  return typeof fallback === "function" ? fallback() : fallback;
}

/** Die naechstgelegene erlaubte Groesse aus `sizes` waehlen —
 *  "so wie sie heute schon Steps klemmt". Quadrierter
 *  euklidischer Abstand statt Wurzel (monoton, spart die sqrt, aendert das Ergebnis nicht) —
 *  bei Gleichstand gewinnt der ERSTE Treffer in `sizes` (Katalog-Reihenfolge = Praeferenz,
 *  z. B. SDXL-Turbos `[512, 1024]`: 768 liegt genau in der Mitte und landet deshalb auf 512).
 *  `sizes` ist nie leer — jedes builtin-Modell traegt mindestens einen Eintrag (Katalog). */
function nearestSize(width: number, height: number, sizes: readonly SizeOption[]): SizeOption {
  let best: SizeOption = sizes[0]!;
  let bestDist = Infinity;
  for (const s of sizes) {
    const dist = (s.width - width) ** 2 + (s.height - height) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = s;
    }
  }
  return best;
}

/** Startwert ohne Angabe: im comfy-Modus der des img2img-Workflows, sonst der allgemeine. */
function denoiseStart(ctx: HardenContext): number {
  const w = ctx.mode === "comfy" ? ctx.comfy.workflow : null;
  return w !== null && w.role === "img2img" ? w.slots.workflowDenoise : DENOISING.default;
}

export function hardenParams(input: HardenInput, ctx: HardenContext): GenParams {
  const caps = backendCapabilities(toBackendContext(ctx.mode, ctx.builtinModel, ctx.comfy));
  // clampInt gibt seinen Fallback UNGEPRUEFT zurueck — ein defaultSteps von 20 landete im
  // builtin-Modus (dessen Katalog-Maximum liegt seit 0.12 bei 8, davor 4) sonst unveraendert
  // im Ergebnis. Deshalb wird auch er geklemmt;
  // das faengt zugleich ein kaputtes defaultSteps aus einer handeditierten data.json.
  const fallbackSteps = clampInt(ctx.defaultSteps, caps.minSteps, caps.maxSteps, caps.minSteps);
  // Kann das Backend kein img2img, faellt die ganze Vorlage weg — still, wie Negativ-Prompt
  // und CFG (Keine-Attrappen-Linie). Das SIGNAL ist die Anwesenheit, nicht der Pfad darin.
  const wanted = caps.initImage ? input.initImage : undefined;
  // Groesse klemmen wie Steps: `caps.sizes` ist im builtin-Modus immer gesetzt (jedes Modell
  // traegt seinen Katalog) — ein unpassendes Paar wird auf die naechstgelegene erlaubte Groesse
  // gezogen, nicht abgelehnt. `caps.sizes === null` heisst freie Wahl (Server-Modus); dort bleibt
  // der bisherige Finite-Guard die einzige Absicherung. `caps.fixedSize` deckt sich fuer
  // Ein-Groessen-Modelle (SD-Turbo) mit dem naechstgelegenen Treffer aus `sizes` — kein
  // Sonderfall mehr noetig.
  // Ohne Angabe gilt im comfy-Modus die Groesse des Workflows.
  const start = (ctx.mode === "comfy" ? workflowSize(ctx.comfy.workflow) : null) ?? DEFAULT_SIZE;
  const wantedWidth = finite(input.width, start.width);
  const wantedHeight = finite(input.height, start.height);
  const size = caps.sizes ? nearestSize(wantedWidth, wantedHeight, caps.sizes) : { width: wantedWidth, height: wantedHeight };
  const steps = clampInt(input.steps ?? ctx.defaultSteps, caps.minSteps, caps.maxSteps, fallbackSteps);
  // Eine Vorlage ohne Denoise gibt es seit dem ComfyUI-Bearbeiten: es fuehrt die Vorlage als Referenz, nicht als
  // Startlatent — ein Wert hier waere eine Angabe ueber etwas, das nicht stattfindet.
  const rawDenoising = wanted === undefined || !caps.denoising ? null : clamp(input.denoising ?? NaN, DENOISING.min, DENOISING.max, denoiseStart(ctx));
  // Seit 0.12 ohne Sonderfall: beide Backends melden den eingestellten Wert. Die
  // builtin-Engine interpoliert ihren Einstiegspunkt (denoiseEntry im Scheduler),
  // statt auf `steps` Positionen zu rasten.
  const denoising = rawDenoising;
  return {
    prompt: input.prompt,
    // Ein Regler, den das Backend nicht kann, wird nicht abgelehnt, sondern neutralisiert —
    // der Aufrufer sieht am Rueckgabewert, was daraus wurde (Keine-Attrappen-Linie).
    negativePrompt: caps.negativePrompt ? (input.negativePrompt ?? "") : "",
    // Drei Ausgaenge, einer je Modus — und der Unterschied zwischen den beiden unteren ist
    // der ganze Punkt:
    //   builtin     → 1     "keine Guidance" ist hier WAHR: SD-Turbo ist destilliert.
    //   comfy       → null  Das Plugin hat den Wert nicht bestimmt — `patchWorkflow` fasst
    //                       das CFG-Feld des Samplers nicht an, der Lauf rechnet mit dem
    //                       Wert des Nutzer-Workflows. Eine 1 hier stuende als Tatsache in
    //                       jeder Ergebnis-Notiz, und wer das Bild reproduzieren will,
    //                       stellte seinen Workflow auf 1 und bekaeme ein anderes Bild.
    //   playground  → null  Der Kurzbefehl kennt gar kein CFG-Konzept — dieselbe Ehrlichkeit
    //                       wie bei comfy, nur aus einem anderen Grund (kein Sampler, keine
    //                       Diffusion, die das Plugin je sehen wuerde).
    //   server      → Wert  unveraendert, wie bisher.
    // Verzweigt ueber `ctx.mode`, nicht ueber `caps.cfg`: `caps.cfg === false` sagt nur „kein
    // Regler", nicht, WARUM — und genau diese zwei Warum unterscheiden sich hier.
    cfg: ctx.mode === "comfy" || ctx.mode === "playground" ? null : caps.cfg ? finite(input.cfg, CFG.default) : 1,
    width: size.width,
    height: size.height,
    steps,
    seed: finite(input.seed, () => ctx.randomSeed()),
    model: ctx.model,
    date: isoStamp(ctx.now),
    initImage: wanted?.ref ?? null,
    // Ohne Vorlage kein Ausschnitt (Keine-Attrappen-Linie wie bei `denoising`).
    initCrop: wanted === undefined ? null : parseCrop(input.initCrop),
    denoising,
  };
}
