// vendored from obsidian-kit@0.169.0, src/pure/image-server-reply.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Welche Art Bildserver hat geantwortet? Ein Status 200 genügt dafür nicht: manche Server (LM Studio) beantworten jeden Pfad damit und schreiben `{ "error": … }` in den Inhalt.
// Herkunft: local-image-generator (Welle 50). Kein DOM, kein `obsidian`-Import.

/** Ist das die Antwort eines A1111-kompatiblen Servers (A1111, Forge, SD.Next, Draw Things) auf `GET /sdapi/v1/options`? Ein Modellname ist nicht verlangt, nicht jeder Server nennt einen. */
export function isSdapiOptions(json: unknown): boolean {
  return typeof json === "object" && json !== null && !Array.isArray(json) && !("error" in json);
}

/** Ist das die Antwort eines ComfyUI auf `GET /system_stats`? Verlangt wird nur eines der beiden Felder; die Zahlen darin fehlen älteren Fassungen (wer sie braucht: `ComfyClient.systemStats`, code-kit). */
export function isComfyStats(json: unknown): boolean {
  const o = json as { system?: unknown; devices?: unknown } | null | undefined;
  return (typeof o?.system === "object" && o.system !== null) || Array.isArray(o?.devices);
}
