// vendored from obsidian-kit@0.127.0, src/apps/local-image-generator/core/txt2img.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// A1111-kompatibler Client — pure, HTTP injiziert; Referenz:
// yijing-oracle/src/obsidian/image-client.ts. Deckt Draw Things, A1111, Forge, SD.Next.
// Spricht ZWEI Endpunkte: txt2img und (seit 0.8) img2img. Der Auftrag entscheidet, nicht
// der Aufrufer — deshalb heisst die Klasse nicht mehr Txt2ImgClient.
import type { Crop } from "../../../kit/crop";
import { normalizeEndpoint } from "../../../kit/endpoint";
import type { EngineChoice } from "./settings";

/** Der Status-Endpunkt je Server-Sorte. Die REGISTRY fuehrt diese Probe nebenan als
 *  Kit-Kandidaten mit dem Vermerk, die zwei Exemplare unterschieden sich NUR in der URL —
 *  genau das ist hier die ganze Verzweigung. `builtin` hat keinen Server und kommt hier
 *  nie an; die Signatur nimmt den Modus trotzdem, damit der Aufrufer nicht selbst
 *  entscheiden muss, ob er fragen darf. */
export function statusUrlFor(mode: EngineChoice, endpoint: string): string {
  const base = normalizeEndpoint(endpoint);
  return mode === "comfy" ? `${base}/system_stats` : `${base}/sdapi/v1/options`;
}

export type HttpPostJson = (url: string, body: unknown) => Promise<{ status: number; json: unknown }>;

export interface ImageRequest {
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  steps: number;
  seed: number;
  /** `null` heisst „das Plugin hat den Wert nicht bestimmt" (comfy-Modus, s. GenParams.cfg).
   *  Der A1111-Client laesst `cfg_scale` dann weg, statt eine Zahl zu erfinden — im
   *  Server-Modus kommt hier per Haertung immer eine Zahl an, der Weglass-Zweig ist also die
   *  ehrliche Antwort auf einen Fall, den dieser Client gar nicht sieht. */
  cfg: number | null;
  /** Die BYTES der Vorlage (Base64-PNG ohne `data:`-Praefix), null bei txt2img. Heisst
   *  bewusst anders als `GenParams.initImage` (dort: der Vault-PFAD) — der Auftrag traegt
   *  das Bild, das Rezept nur seine Herkunft. Bei gleichem Namen haette der Spread
   *  `{ ...params, … }` in runGeneration still einen Pfad als Bilddaten verschickt; als
   *  Pflichtfeld mit eigenem Namen faengt das der Typecheck ab. */
  initImageData: string | null;
  /** Gewaehlter Ausschnitt der Vorlage (normalisiert), null = nicht gewaehlt. Die eingebaute
   *  Engine rechnet damit (`decodeImage`); fuer die HTTP-Backends schneidet der Wirt das Bild
   *  VOR dem Auftrag zu — `initImageData` ist dort schon der Ausschnitt, der Client sieht ihn nicht. */
  initCrop?: Crop | null;
  /** Nur bei img2img gesetzt (A1111: `denoising_strength`). */
  denoising: number | null;
  /** Abbruch durch den Aufrufer (Provider-API `signal`, seit 2026-09-06). **Was ein Backend damit tun
   *  KANN, ist verschieden — und der Unterschied ist zugesagt, nicht zufaellig:** die
   *  eingebaute Engine bricht ihre Diffusionsschleife wirklich ab, die HTTP-Backends
   *  koennen es nicht (`requestUrl` kennt weder Abort noch Timeout, s. AGENTS.md) und
   *  beenden nur ihre Wartezeit — der Server rechnet fertig. Ein Backend, das `signal`
   *  ignoriert, bleibt korrekt: der Abbruch greift dann erst beim naechsten Auftrag. */
  signal?: AbortSignal;
}

export interface ImageBackend {
  /** Liefert das Bild als Base64-PNG; wirft Error mit Klartext bei Fehlschlag. */
  generate(req: ImageRequest): Promise<string>;
}

export class A1111Client implements ImageBackend {
  constructor(
    private readonly endpoint: string,
    private readonly post: HttpPostJson,
  ) {}

  async generate(req: ImageRequest): Promise<string> {
    // Die Bytes im Auftrag entscheiden den Endpunkt. Beide sprechen denselben Body-Stil,
    // img2img ergaenzt nur `init_images` und `denoising_strength`.
    // Was dieser Client kann: einen NICHT begonnenen Auftrag sein lassen. Was er nicht
    // kann: einen laufenden zuruecknehmen — `requestUrl` kennt weder Abort noch Timeout
    // (AGENTS.md). Deshalb steht die Pruefung hier vorn und nicht irgendwo im Aufruf.
    if (req.signal?.aborted === true) throw new Error("Lauf abgebrochen (aborted)");
    const img2img = req.initImageData !== null;
    const kind = img2img ? "img2img" : "txt2img";
    const url = `${normalizeEndpoint(this.endpoint)}/sdapi/v1/${kind}`;
    const { status, json } = await this.post(url, {
      prompt: req.prompt,
      negative_prompt: req.negativePrompt,
      width: req.width,
      height: req.height,
      steps: req.steps,
      seed: req.seed,
      ...(req.cfg !== null ? { cfg_scale: req.cfg } : {}),
      ...(img2img ? { init_images: [req.initImageData], denoising_strength: req.denoising } : {}),
    });
    // Der Endpunktname steht in der Meldung: ein Server, der txt2img kann und img2img nicht
    // (oder umgekehrt), ist sonst nicht von einem toten Server zu unterscheiden.
    if (status !== 200) throw new Error(`${kind} HTTP ${status}`);
    const images = (json as { images?: unknown })?.images;
    const first: unknown = Array.isArray(images) ? images[0] : undefined;
    if (typeof first !== "string" || !first) throw new Error(`${kind}: empty result`);
    return first;
  }
}

/** Aktives Modell aus GET /sdapi/v1/options. Zwei Schreibweisen im Feld:
 *  A1111/Forge/SD.Next liefern `sd_model_checkpoint`, Draw Things liefert `model`
 *  (verifiziert am laufenden Server, 2026-08-03: `model: "flux_2_dev_i8x.ckpt"`, kein
 *  sd_model_checkpoint). `sd_model_checkpoint` hat Vorrang — es ist das spezifischere
 *  A1111-Feld, `model` ist im Options-Objekt ein generischerer Name.
 *  null nur, wenn keins von beiden brauchbar ist → UI zeigt "(im Server gewählt)". */
export function parseOptionsModel(json: unknown): string | null {
  const o = json as { sd_model_checkpoint?: unknown; model?: unknown } | null;
  for (const v of [o?.sd_model_checkpoint, o?.model]) {
    if (typeof v === "string" && v !== "") return v;
  }
  return null;
}

/** Fortschritt aus GET /sdapi/v1/progress als ganze Prozent — null bei fremder Form
 *  (Fallback der Statuszeile: Sekundenzähler statt Prozent). */
export function parseProgressPct(json: unknown): number | null {
  const v = (json as { progress?: unknown } | null)?.progress;
  return typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) : null;
}

export type HttpGetJson = (url: string) => Promise<{ status: number; json: unknown }>;

/** Ein Poller pro Lauf für GET /sdapi/v1/progress. Draw Things kennt den Endpunkt nicht
 *  (404, gemessen 2026-08-04 und 2026-08-17) — nach dem ersten 404 wird nicht mehr gefragt,
 *  sonst gingen pro Bild ~240 garantiert vergebliche Anfragen gegen einen rechnenden
 *  Server. Nur 404 heißt „kennt den Endpunkt nicht"; Timeout und 5xx sind vorübergehend
 *  und schalten nichts ab. poll() liefert immer null statt zu werfen — die Statuszeile
 *  zählt dann Sekunden. */
export class ProgressPoller {
  private unsupported = false;

  constructor(
    private readonly endpoint: string,
    private readonly get: HttpGetJson,
  ) {}

  async poll(): Promise<number | null> {
    if (this.unsupported) return null;
    try {
      const { status, json } = await this.get(`${normalizeEndpoint(this.endpoint)}/sdapi/v1/progress`);
      if (status === 404) { this.unsupported = true; return null; }
      return status === 200 ? parseProgressPct(json) : null;
    } catch {
      return null;
    }
  }
}
