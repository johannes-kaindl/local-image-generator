// vendored from obsidian-kit@0.168.0, src/apps/local-image-generator/core/resolve-endpoint.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Zwei Rollen an einem LLM Endpoint Manager statt zwei Settings-Felder (Entscheidung
// Johannes 2026-09-17, Welle 7). Server- und Comfy-Modus fragen unabhängig voneinander nach
// einem Endpunkt der Capability "image"; ohne installierten Manager und ohne gespeicherte Wahl
// bleibt `settings.endpoint` die eine Wahrheit für beide Modi, keine Migration nötig.
import type { EndpointConfig } from "../../../kit/endpoint_config";
import {
  resolveEndpointSource,
  type EndpointChoice,
  type EndpointSourceResult,
  type LlmEndpointManagerApi,
} from "../../../kit/endpoint-source";

export type EndpointRole = "server" | "comfy";

/** Der bisherige einzelne String als EIN-Element-Fallback-Liste — es gibt (noch) keinen
 *  eigenen Listen-Editor in diesem Plugin (anders als lingotuner/yijing-oracle), nur das
 *  eine Textfeld. Leer heißt „nichts konfiguriert", nicht „ein leerer Eintrag". */
export function localImageEndpoints(endpoint: string): EndpointConfig[] {
  const url = endpoint.trim();
  return url ? [{ url }] : [];
}

/** Ein Durchlauf für eine der beiden Rollen: Manager zuerst (falls installiert und ein
 *  Endpunkt mit Capability "image" liefert), sonst das lokale `endpoint`-Feld. `ping` prüft
 *  EINEN Endpunkt (Aufrufer reicht den bestehenden Erreichbarkeits-Check durch). Wirft nie: der Manager ist ein fremdes
 *  Plugin, eine Antwort in unbekannter Form ist `config: null` mit Grund. */
export async function resolveImageEndpoint(
  role: EndpointRole,
  choice: EndpointChoice,
  localEndpoint: string,
  manager: LlmEndpointManagerApi | null,
  ping: (cfg: EndpointConfig) => Promise<boolean>,
): Promise<EndpointSourceResult> {
  const resolved = resolveEndpointSource(
    {
      manager,
      local: localImageEndpoints(localEndpoint),
      capability: "image",
      choice,
      // Zusage: Text geht nur an den gewählten Endpunkt. Fällt er aus (abgeschaltet, gelöscht, ohne Schlüssel), springt keiner ein (`strictChoice`).
      strictChoice: true,
      caller: `local-image-generator/${role}`,
    },
    ping,
  );
  const r = await resolved.catch((): EndpointSourceResult => ({
    kind: "manager", config: null, model: "", reason: "unreachable", family: null, familySource: "none", backend: "unknown", backendSource: "none", sentModel: "",
  }));
  if (r.config === null || (typeof r.config?.url === "string" && r.config.url.trim() !== "")) return r;
  return { ...r, config: null, reason: "no-endpoint" };
}
