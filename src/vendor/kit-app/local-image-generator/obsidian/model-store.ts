// vendored from obsidian-kit@0.161.1, src/apps/local-image-generator/obsidian/model-store.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Die Asset-Ablage des Plugins: Cache API im Electron-Profil, AUSSERHALB des Vaults. Die Mechanik (Streaming mit mitlaufender Prüfsumme, Abbruch, Stillstands-Frist, Migration alter
// Schlüssel) ist code-kit `web/asset-store` (`AssetStore`); hier steht nur, was am Manifest dieses Plugins hängt: `cacheKey()` bleibt (Bestandsdownloads), nur HTTP 200 zählt
// (ein 206 ist ein halber Bereich), und das Kit kennt jede Datei unter ihrem Manifest-Pfad (er steht so in Fortschritt und Fehlertexten). Kein obsidian-Import.
//
// Transport ist `activeWindow.fetch` als Member-Access — PROF-OBS-12 erlaubt das genau für den Fall „unvermeidbar": speicherkonstantes Streaming einer 1,7-GB-Datei in die
// Cache API geht nur mit einem ReadableStream. Globales `fetch` ist gebannt (no-restricted-globals) und bleibt es.
import { assetUrl, cacheKey, legacyCacheKey, type AssetFile, type AssetKey } from "../core/model-manifest";
import type { CacheLike } from "../../../kit/cache-download";
import { AssetStore, type AssetProgress, type AssetSet } from "../../../kit/asset-store";
import { Sha256 } from "../../../kit/sha256";

export const ASSET_CACHE_NAME = "local-image-generator-assets";

// Der Cache-API-Port kommt aus dem Kit-Modul und wird hier nur weitergereicht — tests/model-store.test.ts importiert den Typ von hier.
export type { CacheLike };

export interface StoreDeps {
  openCache: () => Promise<CacheLike>;
  fetchFn: (url: string, init: { signal: AbortSignal }) => Promise<Response>;
  /** Frist ohne ein einziges Byte, nach der ein Download als hängend gilt (Default 60 s). Kein
   *  Gesamt-Timeout: 2,6 GB dürfen so lange dauern, wie die Leitung braucht. */
  stallMs?: number;
  /** Timer für die Stall-Frist: stellt `fn` in `ms` ms ein und liefert eine Cancel-Funktion.
   *  Default window.setTimeout/clearTimeout (Store-Regel prefer-window-timers). */
  timer?: (fn: () => void, ms: number) => () => void;
}

const realDeps: StoreDeps = {
  openCache: () => caches.open(ASSET_CACHE_NAME),
  fetchFn: (url, init) => activeWindow.fetch(url, init),
  timer: (fn, ms) => {
    const id = window.setTimeout(fn, ms);
    return () => window.clearTimeout(id);
  },
};

const DEFAULT_STALL_MS = 60_000;

export class ModelStore {
  constructor(private readonly deps: StoreDeps = realDeps) {}

  /** Der Kit-Speicher für genau diese Dateien. Kit-Schlüssel und Kit-Dateiname sind der Manifest-Pfad. */
  private over(files: readonly AssetFile[], baseUrl = ""): { kit: AssetStore; set: AssetSet } {
    const byPath = new Map(files.map((f) => [f.path, f]));
    const own = (path: string): AssetFile => {
      const f = byPath.get(path);
      if (f === undefined) throw new Error(`unknown asset: ${path}`);
      return f;
    };
    const kit = new AssetStore({
      openCache: this.deps.openCache,
      fetchFn: this.deps.fetchFn,
      namespace: "lig-asset",
      urlFor: (f) => assetUrl(baseUrl, own(f.fileName)),
      keyFor: (f) => cacheKey(own(f.fileName)),
      legacyKeysFor: (f) => [legacyCacheKey(own(f.fileName))],
      createHasher: () => new Sha256(),
      accept: (r) => r.status === 200,
      // stallMs und timer wirken NUR zusammen: fehlt eines, prueft das Kit gar nicht auf Stillstand.
      stallMs: this.deps.stallMs ?? DEFAULT_STALL_MS,
      timer: this.deps.timer ?? realDeps.timer!,
    });
    const set: AssetSet = { id: "model", assets: files.map((f) => ({ key: f.path, fileName: f.path, bytes: f.bytes, sha256: f.sha256, license: "" })) };
    return { kit, set };
  }

  async cachedKeys(files: readonly AssetFile[]): Promise<AssetKey[]> {
    const { kit, set } = this.over(files);
    const cached = new Set(await kit.cachedKeys(set));
    return files.filter((f) => cached.has(f.path)).map((f) => f.key);
  }

  async isComplete(files: readonly AssetFile[]): Promise<boolean> {
    return (await this.cachedKeys(files)).length === files.length;
  }

  /** Lädt alle noch fehlenden Dateien der Liste. Fertige Dateien bleiben bei Abbruch/Fehler im Cache; die angefangene wird verworfen. Wirft einen AbortError
   *  (`isAbortError`), AssetIntegrityError (`fileName` ist der Pfad im Manifest) oder Error. */
  async download(files: readonly AssetFile[], baseUrl: string, onProgress: (p: AssetProgress) => void, signal: AbortSignal): Promise<void> {
    const { kit, set } = this.over(files, baseUrl);
    await kit.download(set, onProgress, signal);
  }

  async getBuffer(file: AssetFile): Promise<ArrayBuffer> {
    const { kit, set } = this.over([file]);
    return kit.getBuffer(set, file.path);
  }

  async getText(file: AssetFile): Promise<string> {
    const { kit, set } = this.over([file]);
    return kit.getText(set, file.path);
  }

  async deleteAll(files: readonly AssetFile[]): Promise<void> {
    const { kit, set } = this.over(files);
    await kit.remove(set);
  }

  /** Einmalige Cache-zu-Cache-Migration bestehender SD-Turbo-Downloads auf die modell-qualifizierten Schluessel (`cacheKey()` qualifiziert seit 2026-08-24 mit dem
   *  Modell), ohne Netzzugriff. Ohne sie faende `isComplete()` die ~2,5 GB einer Bestandsinstallation nie wieder. Idempotent. */
  async migrateLegacyKeys(files: readonly AssetFile[]): Promise<void> {
    const { kit, set } = this.over(files);
    await kit.migrateKeys(set);
  }
}
