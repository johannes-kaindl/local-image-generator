// vendored from obsidian-kit@0.131.0, src/apps/local-image-generator/obsidian/http.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Netz-Helfer über Obsidians requestUrl (CORS-frei) — kapselt den obsidian-Import,
// damit A1111Client pure bleibt. Muster: yijing-oracle/src/obsidian/http.ts.
import { requestUrl } from "obsidian";
import { withTimeout } from "../../../kit/timeout";
import { bytesToBase64 } from "../../../kit/data-url";
import { type ComfyTransport } from "../core/comfy/client";
import { openTextSocket } from "../../../kit-obsidian/text-socket";

/** Passt zu HttpPostJson in core/txt2img.ts. Default-Timeout 30 min: große Bilder auf
 *  langsamen Servern können Minuten dauern — der Timeout ist nur die Notbremse gegen
 *  ewiges Hängen, requestUrl kennt weder timeout noch Abort. */
export async function httpPostJson(url: string, body: unknown, timeoutMs = 1_800_000): Promise<{ status: number; json: unknown }> {
  const raced = await withTimeout(
    requestUrl({ url, method: "POST", contentType: "application/json", body: JSON.stringify(body), throw: false }).then((r) => {
      let json: unknown = undefined;
      try { json = r.json; } catch { /* nicht-JSON-Body → json bleibt undefined */ }
      return { status: r.status, json } as const;
    }),
    timeoutMs,
    window,
  );
  if (raced.timedOut) throw new Error(`timeout after ${timeoutMs} ms`);
  return raced.value;
}

/** GET mit kurzem Timeout — für options-/progress-Discovery (3 s). */
export async function httpGetJson(url: string, timeoutMs = 3000): Promise<{ status: number; json: unknown }> {
  const raced = await withTimeout(
    requestUrl({ url, throw: false }).then((r) => {
      let json: unknown = undefined;
      try { json = r.json; } catch { /* nicht-JSON-Body → json bleibt undefined */ }
      return { status: r.status, json } as const;
    }),
    timeoutMs,
    window,
  );
  if (raced.timedOut) throw new Error(`timeout after ${timeoutMs} ms`);
  return raced.value;
}

/** Rohe Bytes per POST — fuer den multipart-Upload der Vorlage an ComfyUI (`/upload/image`). `requestUrl` kennt kein
 *  FormData; der Koerper kommt fertig aus dem Kit (`multipart-body`). Der Puffer wird auf genau die Bytes der Ansicht
 *  zugeschnitten: ein `subarray` haengte sonst den Rest seines Puffers an. Grenze 30 min wie beim JSON-POST. */
export async function httpPostBytes(url: string, body: Uint8Array, contentType: string, timeoutMs = 1_800_000): Promise<{ status: number; json: unknown }> {
  const buf = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer;
  const raced = await withTimeout(
    requestUrl({ url, method: "POST", contentType, body: buf, throw: false }).then((r) => {
      let json: unknown = undefined;
      try { json = r.json; } catch { /* nicht-JSON-Body → json bleibt undefined */ }
      return { status: r.status, json } as const;
    }),
    timeoutMs,
    window,
  );
  if (raced.timedOut) throw new Error(`timeout after ${timeoutMs} ms`);
  return raced.value;
}

/** Binärantwort als Base64 — für ComfyUIs /view, das ein PNG liefert, kein JSON.
 *  `arrayBuffer` ist der einzige Weg, den requestUrl für Bytes anbietet. Der Timeout ist
 *  großzügig wie beim POST: das Bild kann groß sein. */
export async function httpGetBase64(url: string, timeoutMs = 1_800_000): Promise<{ status: number; base64: string }> {
  const raced = await withTimeout(
    requestUrl({ url, throw: false }).then((r) => {
      return { status: r.status, base64: r.status === 200 ? bytesToBase64(new Uint8Array(r.arrayBuffer)) : "" } as const;
    }),
    timeoutMs,
    window,
  );
  if (raced.timedOut) throw new Error(`timeout after ${timeoutMs} ms`);
  return raced.value;
}

/** Fertig verdrahteter Transport für ComfyClient — bündelt die vier Netzwege plus Uhr und
 *  Warten, damit der pure Client nichts davon selbst kennen muss.
 *  uebernommen aus yijing-oracle/src/obsidian/http.ts, 2026-09-06 */
export function comfyTransport(): ComfyTransport {
  return {
    postJson: (url, body) => httpPostJson(url, body),
    // Kurzer Timeout (3 s Default), weil /history im Sekundentakt gepollt wird und ein
    // haengender Poll den naechsten nicht aufhalten soll. Das ist NUR zulaessig, weil
    // `ComfyClient.waitForImage` einen geworfenen Poll faengt und weiterpollt: /history ist
    // der Ergebniskanal, und ohne das Fangen beendete ein einziger langsamer Poll den Lauf,
    // waehrend das Bild auf dem Server fertig ist (I1, Branch-Abschlussreview 2026-09-06).
    // Wer dort das try/catch entfernt, muss diesen Timeout mitentfernen.
    getJson: (url) => httpGetJson(url),
    getBase64: (url) => httpGetBase64(url),
    postBytes: (url, body, contentType) => httpPostBytes(url, body, contentType),
    sleep: (ms) => new Promise((r) => window.setTimeout(r, ms)),
    now: () => Date.now(),
    // Renderer-WebSocket aus dem Kit (`text-socket`). Gemessen (Johannes, 2026-10-17; hier 2026-10-18
    // gegen ein echtes ComfyUI 0.37): der Handshake aus Obsidian (`Origin: app://obsidian.md`) geht mit
    // `--enable-cors-header app://obsidian.md` durch; ComfyUI 0.30.0 wies ihn mit 403 ab. Ein
    // Fehlschlag ist kein Fehler des Laufs: die Statuszeile faellt auf den Sekundenzaehler zurueck.
    openProgress: openTextSocket,
  };
}
