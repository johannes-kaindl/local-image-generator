// vendored from obsidian-kit@0.166.0, src/apps/local-image-generator/core/model-manifest.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Katalog der eingebauten Modelle — die redaktionelle Seite (Kennung, Lizenz,
// Attribution, Regler-Bereich) steht hier; Pfade, Größen und SHA-256 kommen aus dem Manifest, das der Build des
// Plugins erzeugt (dort `scripts/build-assets.mjs`) und das `mountLocalImageGenerator` hier einsetzt
// (`setEngineAssets`): die Summen entstehen aus den Konversionen und dem `onnxruntime-web` des Plugins, das Kit kennt
// sie nicht. Bis zum Einsetzen sind `BUILTIN_MODELS` leer und `RUNTIME_WASM` ungesetzt. Zwei Modelle (SD-Turbo,
// SDXL-Turbo) sind benannte Teile (`ModelPart`) über `assetsFor()` aufgelöst — kein Umbau für ein drittes Modell. Pure,
// obsidian-frei.
import { joinAssetUrl } from "../../../kit/asset-store";
import { missingBytes as kitMissingBytes } from "../../../kit/asset-bytes";
import type { SizeOption } from "./generation";
import { baseName } from "../../../kit/rel-path";

export type AssetKey = string;

export interface AssetFile {
  key: AssetKey;
  /** Pfad relativ zur Basis-URL, z. B. "sd-turbo/unet/model.onnx". Traegt den Modellordner
   *  bereits (aus GENERATED_ASSETS) — hier NICHT nochmal praefigieren. */
  path: string;
  bytes: number;
  sha256: string;
  kind: "onnx" | "json" | "text" | "wasm" | "data";
}

export type BuiltinModelId = "sd-turbo" | "sdxl-turbo";

/** Ein benannter Modellteil: die Hauptdatei plus optionale External-Data-Buckets
 *  (SDXL-Turbos UNet ist ueber 2 GiB und deshalb gestueckelt, s. AGENTS.md-Gotchas). */
export interface ModelPart {
  file: AssetFile;
  data: readonly AssetFile[];
}

export interface TokenizerFiles {
  vocab: AssetFile;
  merges: AssetFile;
}

interface BuiltinModelBase {
  id: BuiltinModelId;
  label: string;
  license: { name: string; url: string };
  attribution: string;
  steps: { min: number; max: number; default: number };
  /** Ausgabeformate, die dieses Modell beherrscht (SD-Turbo: nur 512², SDXL-Turbo: auch 1024²). */
  sizes: readonly SizeOption[];
  vaeScaling: number;
}

export type BuiltinModel =
  | (BuiltinModelBase & {
      kind: "sd";
      parts: {
        textEncoder: ModelPart;
        unet: ModelPart;
        vaeDecoder: ModelPart;
        /** img2img: Vorlagen-Pixel → Start-Latents. Pflichtteil — txt2img
         *  laedt ihn mit, ruft ihn aber nie auf (`assetsFor` bewacht: keine zweite,
         *  bedingte Ladeschicht fuer einen einzelnen Teil). */
        vaeEncoder: ModelPart;
        tokenizer: TokenizerFiles;
      };
    })
  | (BuiltinModelBase & {
      kind: "sdxl";
      parts: {
        textEncoder: ModelPart;
        textEncoder2: ModelPart;
        unet: ModelPart;
        vaeDecoder: ModelPart;
        vaeEncoder: ModelPart;
        tokenizer: TokenizerFiles;
        tokenizer2: TokenizerFiles;
      };
    });

/** Basis-URL der Assets — das eigene HF-Repo (Spike 2026-08-19: HF reflektiert die CORS-Origin,
 *  Streaming aus dem Renderer geht; ein GitHub-Release täte das nicht). Per Setting überschreibbar
 *  (Spiegel, lokaler Server für den GUI-Smoke).
 *
 *  Der Namespace ist Teil der Vertrauenszusage, nicht Kosmetik: die URL steht als Platzhalter
 *  der Settings-Zeile „Download source" im Bild, und wer 2,5 GB lädt, gleicht den Namen mit dem
 *  Plugin-Autor ab. Er ist deshalb seit 2026-08-21 identisch mit dem GitHub-Profil, auf das
 *  `authorUrl` zeigt. Das alte Repo `v6t2b9/local-image-generator-models` bleibt bestehen —
 *  Installationen von 0.6.0 tragen die alte URL in ihren Settings und lüden sonst ins Leere. */
export const DEFAULT_ASSET_BASE_URL =
  "https://huggingface.co/johannes-kaindl/local-image-generator-models/resolve/main";

/** Eine Datei, wie der Build des Plugins sie misst. */
export interface GeneratedFile {
  path: string;
  bytes: number;
  sha256: string;
}

export type GeneratedEntry = GeneratedFile & { data?: readonly GeneratedFile[] };

type SdTurboEntries = Record<"text_encoder" | "unet" | "vae_decoder" | "vae_encoder" | "vocab" | "merges", GeneratedEntry>;
type SdxlTurboEntries = SdTurboEntries & Record<"text_encoder_2" | "vocab_2" | "merges_2", GeneratedEntry>;

/** Was der Build des Plugins liefert: die Version von `onnxruntime-web`, deren WASM-Datei und je eingebautem Modell die Dateien. */
export interface EngineAssets {
  ortVersion: string;
  runtime: { ort_wasm: GeneratedFile };
  models: { "sd-turbo": SdTurboEntries; "sdxl-turbo": SdxlTurboEntries };
}

/** Cache-Key eines generierten Katalogeintrags modell-qualifizieren — beide Modelle haben
 *  z. B. einen "unet". `g.path` traegt den Modellordner bereits (kein zweites
 *  Praefix, sonst laeuft der Download in einen 404). */
function asset(modelId: BuiltinModelId, key: string, g: { path: string; bytes: number; sha256: string }, kind: AssetFile["kind"]): AssetFile {
  return { key: `${modelId}/${key}`, path: g.path, bytes: g.bytes, sha256: g.sha256, kind };
}

function part(modelId: BuiltinModelId, key: string, g: GeneratedEntry, kind: AssetFile["kind"]): ModelPart {
  const data = (g.data ?? []).map((d, i) => asset(modelId, `${key}.data.${String(i).padStart(3, "0")}`, d, "data"));
  return { file: asset(modelId, key, g, kind), data };
}

/** Version von `onnxruntime-web`, zu der die WASM-Datei gehört; leer, bis `setEngineAssets` lief. */
export let ORT_VERSION = "";
/** Die Runtime-WASM als Asset; gesetzt von `setEngineAssets`. */
export let RUNTIME_WASM: AssetFile;

const sdTurbo = (sdTurboAssets: SdTurboEntries): BuiltinModel => ({
  kind: "sd",
  id: "sd-turbo",
  label: "SD-Turbo",
  license: { name: "Stability AI Community License", url: "https://huggingface.co/stabilityai/sd-turbo/blob/main/LICENSE.md" },
  attribution: "Powered by Stability AI",
  steps: { min: 1, max: 8, default: 4 },
  sizes: [{ width: 512, height: 512 }],
  vaeScaling: 0.18215,
  parts: {
    textEncoder: part("sd-turbo", "text_encoder", sdTurboAssets.text_encoder, "onnx"),
    unet: part("sd-turbo", "unet", sdTurboAssets.unet, "onnx"),
    vaeDecoder: part("sd-turbo", "vae_decoder", sdTurboAssets.vae_decoder, "onnx"),
    vaeEncoder: part("sd-turbo", "vae_encoder", sdTurboAssets.vae_encoder, "onnx"),
    tokenizer: {
      vocab: asset("sd-turbo", "vocab", sdTurboAssets.vocab, "json"),
      merges: asset("sd-turbo", "merges", sdTurboAssets.merges, "text"),
    },
  },
});

const sdxlTurbo = (sdxlTurboAssets: SdxlTurboEntries): BuiltinModel => ({
  kind: "sdxl",
  id: "sdxl-turbo",
  label: "SDXL-Turbo",
  license: { name: "Stability AI Community License", url: "https://huggingface.co/stabilityai/sdxl-turbo/blob/main/LICENSE.md" },
  attribution: "Powered by Stability AI",
  steps: { min: 1, max: 8, default: 4 },
  sizes: [
    { width: 512, height: 512 },
    { width: 1024, height: 1024 },
  ],
  vaeScaling: 0.13025,
  parts: {
    textEncoder: part("sdxl-turbo", "text_encoder", sdxlTurboAssets.text_encoder, "onnx"),
    textEncoder2: part("sdxl-turbo", "text_encoder_2", sdxlTurboAssets.text_encoder_2, "onnx"),
    unet: part("sdxl-turbo", "unet", sdxlTurboAssets.unet, "onnx"),
    vaeDecoder: part("sdxl-turbo", "vae_decoder", sdxlTurboAssets.vae_decoder, "onnx"),
    vaeEncoder: part("sdxl-turbo", "vae_encoder", sdxlTurboAssets.vae_encoder, "onnx"),
    tokenizer: {
      vocab: asset("sdxl-turbo", "vocab", sdxlTurboAssets.vocab, "json"),
      merges: asset("sdxl-turbo", "merges", sdxlTurboAssets.merges, "text"),
    },
    tokenizer2: {
      vocab: asset("sdxl-turbo", "vocab_2", sdxlTurboAssets.vocab_2, "json"),
      merges: asset("sdxl-turbo", "merges_2", sdxlTurboAssets.merges_2, "text"),
    },
  },
});

/** Der Katalog, gefüllt von `setEngineAssets` (dieselbe Reihenfolge wie vor dem Umzug: SD-Turbo zuerst). */
export const BUILTIN_MODELS = {} as Record<BuiltinModelId, BuiltinModel>;

/** Setzt das Manifest des Plugins ein. Aufrufort: der Einstieg `mountLocalImageGenerator`, vor jedem Zugriff auf den Katalog. */
export function setEngineAssets(a: EngineAssets): void {
  const g = a.runtime.ort_wasm;
  ORT_VERSION = a.ortVersion;
  RUNTIME_WASM = { key: "ort_wasm", path: g.path, bytes: g.bytes, sha256: g.sha256, kind: "wasm" };
  BUILTIN_MODELS["sd-turbo"] = sdTurbo(a.models["sd-turbo"]);
  BUILTIN_MODELS["sdxl-turbo"] = sdxlTurbo(a.models["sdxl-turbo"]);
}

export const DEFAULT_BUILTIN_MODEL_ID: BuiltinModelId = "sd-turbo";

export function modelById(id: BuiltinModelId): BuiltinModel {
  return BUILTIN_MODELS[id];
}

export function isBuiltinModelId(v: unknown): v is BuiltinModelId {
  return v === "sd-turbo" || v === "sdxl-turbo";
}

/** Alle Dateien eines Modells (Hauptdateien + External-Data-Buckets + Tokenizer) — OHNE die
 *  Runtime-WASM, die Aufrufer haengen sie separat an (`allAssets()`, `LocalEngineBackend`). */
export function assetsFor(id: BuiltinModelId): AssetFile[] {
  const m = BUILTIN_MODELS[id];
  const parts: ModelPart[] =
    m.kind === "sd"
      ? [m.parts.textEncoder, m.parts.unet, m.parts.vaeDecoder, m.parts.vaeEncoder]
      : [m.parts.textEncoder, m.parts.textEncoder2, m.parts.unet, m.parts.vaeDecoder, m.parts.vaeEncoder];
  const tokenizers: TokenizerFiles[] = m.kind === "sd" ? [m.parts.tokenizer] : [m.parts.tokenizer, m.parts.tokenizer2];

  const files: AssetFile[] = [];
  for (const p of parts) files.push(p.file, ...p.data);
  for (const t of tokenizers) files.push(t.vocab, t.merges);
  return files;
}

/** Basis + Pfad ohne doppelte oder fehlende Slashes. */
export function assetUrl(baseUrl: string, f: AssetFile): string {
  return joinAssetUrl(baseUrl, f.path);
}

/** Cache-Schlüssel — URL-unabhängig (Spiegel/lokaler Server verstecken nie einen vorhandenen
 *  Download) und hash-gebunden (eine neue Konversion bekommt neue Schlüssel, alte Einträge
 *  werden nie für gültig gehalten). Cache-API-Keys müssen URL-förmig sein. */
export function cacheKey(f: AssetFile): string {
  const base = baseName(f.path);
  return `https://lig-asset.invalid/${f.key}/${f.sha256.slice(0, 16)}/${base}`;
}

/** Der Cache-Schluessel vor der Modell-Qualifizierung von `asset()` (seit
 *  2026-08-24 traegt `key` das `${modelId}/`-Praefix). NUR fuer die Einmal-Migration
 *  bestehender SD-Turbo-Downloads gedacht (`ModelStore.migrateLegacyKeys`): ohne sie
 *  faende `isComplete()` die ~2,5 GB jeder Bestandsinstallation nie wieder, und das Panel
 *  boete einen unnoetigen Neudownload an, waehrend die alten Bytes fuer immer im Cache
 *  liegen blieben. Fuer Dateien ohne Modell-Praefix (aktuell nur `ort_wasm`) liefert diese
 *  Funktion denselben Schluessel wie `cacheKey()` — dort ist nichts zu migrieren. NICHT fuer
 *  neue Downloads verwenden. */
export function legacyCacheKey(f: AssetFile): string {
  const base = baseName(f.path);
  const legacyPart = f.key.startsWith("sd-turbo/") ? f.key.slice("sd-turbo/".length) : f.key;
  return `https://lig-asset.invalid/${legacyPart}/${f.sha256.slice(0, 16)}/${base}`;
}

/** Alles, was ein Lauf mit diesem Modell braucht: dessen Dateien PLUS die Runtime-WASM.
 *  `assetsFor` traegt die WASM bewusst nicht (sie gehoert keinem Modell — daran haengt, dass
 *  `removeModel()` sie stehen laesst und dass die Modell-Groessenzeile sie nicht mitzaehlt),
 *  also musste jeder Aufrufer sie anhaengen: acht Stellen, jede eine Gelegenheit, es zu
 *  vergessen (Nachlese 0.9.0). Ein vergessenes `RUNTIME_WASM` faellt nicht als Fehler auf,
 *  sondern als zu kleine Zahl in einer Groessenangabe. */
export function filesFor(id: BuiltinModelId): AssetFile[] {
  return [...assetsFor(id), RUNTIME_WASM];
}

export function allAssets(): AssetFile[] {
  return filesFor(DEFAULT_BUILTIN_MODEL_ID);
}


/** Bytes der Dateien, die noch NICHT im Cache liegen — die Zahl, die ein Download wirklich
 *  kostet; die Summe (samt Pruefung jeder Groesse) rechnet code-kit `asset-bytes`, hier steht nur „vorhanden heisst: Schluessel im Cache“. Seit der VAE-Encoder in
 *  0.11 Pflichtteil wurde, ist eine Bestandsinstallation `not-downloaded`, obwohl ihr nur eine
 *  Datei fehlt (68 MB sd / 137 MB sdxl statt 2,6 / 7,1 GB). Gerechnet wird ueber die ANGEFRAGTE
 *  Liste, nicht ueber den Cache-Umfang: der Cache traegt die Dateien beider Modelle. */
export function missingBytes(files: readonly AssetFile[], cachedKeys: Iterable<AssetKey>): number {
  const cached = new Set(cachedKeys);
  return kitMissingBytes(files, (f) => cached.has(f.key));
}
