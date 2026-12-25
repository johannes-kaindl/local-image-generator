// vendored from obsidian-kit@0.168.0, src/apps/local-image-generator/obsidian/legacy-cache.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { deleteLegacyCache as kitDeleteLegacyCache, hasLegacyCache as kitHasLegacyCache, type CacheStorageLike } from "../../../kit/asset-store";

// Aufräumer für den 0.x-In-Process-Cache: die SD-Turbo-Gewichte (~2,5 GB) liegen
// bei Bestandsinstallationen noch in der Cache API. Name des 0.x-Caches — als Literal geschrieben statt aus
// model-store.ts importiert, weil das heutige model-store.ts einen anderen Cache verwaltet (`ASSET_CACHE_NAME`)
// und dieser Aufräumer gerade NICHT davon abhängen soll.
const LEGACY_CACHE = "local-image-generator-models";

// Erst beim Aufruf auf `caches` zugreifen: fehlt die Cache API, faengt der Kit-Aufraeumer den Fehler.
const storage: CacheStorageLike = {
  has: async (name) => caches.has(name),
  open: async (name) => caches.open(name),
  delete: async (name) => caches.delete(name),
};

/** Liegen noch 0.4-Gewichte da? Zählt Einträge, nicht den Namen: ein leerer Cache wird still entfernt (code-kit `asset-store`). */
export const hasLegacyCache = (): Promise<boolean> => kitHasLegacyCache(storage, LEGACY_CACHE);

export const deleteLegacyCache = (): Promise<void> => kitDeleteLegacyCache(storage, LEGACY_CACHE);
