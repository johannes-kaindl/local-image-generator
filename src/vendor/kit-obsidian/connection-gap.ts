// vendored from obsidian-kit@0.161.1, src/obsidian/connection-gap.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** connection-gap — was an der Verbindung zum Einrichten fehlt (Spec E4: Warnzeichen in den Einstellungen nur, wo Endpunkt oder Modell fehlt).
 *
 *  Herkunft: lingotuner `settings-tab` (Welle 46), gehoben in Welle 49 für transmute, local-image-generator, protocol-droid und pseudonymizer. */
import type { App } from "obsidian";
import type { EndpointSourceResult } from "../kit/endpoint-source";
import type { EndpointConfig } from "../kit/endpoint_config";
import { findEndpointManager } from "./endpoint-source";

export type ConnectionGap = "endpoint" | "model" | null;

/** `endpoints`: die lokale Liste des Plugins (leer bei `managerOnly`); `resolution`: die letzte Auflösung der Verbindung (`onResolved`), `null` vor der ersten.
 *  Ein eingerichteter, gerade nicht erreichbarer Server ist keine Lücke. Ein leeres Modell heißt „der Server wählt“ und fehlt nur bei Ollama, das ohne
 *  Modellnamen keine Anfrage annimmt. */
export function connectionGap(app: App, endpoints: readonly Pick<EndpointConfig, "url">[], resolution: EndpointSourceResult | null): ConnectionGap {
  if (findEndpointManager(app) === null && !endpoints.some((e) => e.url.trim() !== "")) return "endpoint";
  if (resolution === null) return null;
  // `reason` setzt nur der Manager-Weg; ohne ihn heißt „kein config“ bei vorhandener Zeile: nicht erreichbar.
  if (resolution.config === null) return resolution.kind === "manager" && resolution.reason !== undefined && resolution.reason !== "unreachable" ? "endpoint" : null;
  return resolution.model === "" && resolution.backend === "ollama" && (resolution.transport ?? "http") === "http" ? "model" : null;
}
