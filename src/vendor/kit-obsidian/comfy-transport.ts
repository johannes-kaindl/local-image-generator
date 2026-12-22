// vendored from obsidian-kit@0.160.0, src/obsidian/comfy-transport.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/**
 * `obsidianComfyTransport` (Welle 49): der `ComfyTransport` aus code-kit über Obsidians `requestUrl` (CORS-frei) und den Fortschritts-Socket `openTextSocket`.
 * Herkunft local-image-generator `obsidian/http.ts` (dort aus yijing-oracle übernommen, 2026-09-06). HTTP-Status bleibt Antwort, Netzfehler und Frist werfen.
 *
 * Fristen: `getJson` 3 s, weil `/history` im Sekundentakt gepollt wird und ein hängender Poll den nächsten nicht aufhalten soll. Das ist nur zulässig, weil
 * `ComfyClient.waitForImage` einen geworfenen Poll fängt und weiterpollt (ein einziger langsamer Poll beendete sonst den Lauf, während das Bild auf dem Server
 * fertig ist). Alle anderen Wege 30 min: große Bilder auf langsamen Servern dauern Minuten, die Frist ist nur die Notbremse (`requestUrl` kennt keinen Abbruch).
 *
 * Fortschritt: der Handshake aus Obsidian (`Origin: app://obsidian.md`) braucht am Server `--enable-cors-header app://obsidian.md` (gemessen 2026-10-18 gegen ComfyUI 0.37);
 * scheitert er, läuft der Auftrag ohne Balken weiter.
 */
import type { ComfyTransport } from "../kit/comfy-client";
import { realClock } from "./clock";
import { requestJsonOrThrow, type JsonRequest, type JsonResponse } from "./request";
import { openTextSocket } from "./text-socket";

const RENDER_TIMEOUT_MS = 30 * 60_000;
const POLL_TIMEOUT_MS = 3_000;

export function obsidianComfyTransport(): ComfyTransport {
  const send = (req: JsonRequest, timeoutMs = RENDER_TIMEOUT_MS): Promise<JsonResponse> => requestJsonOrThrow(req, { timeoutMs });
  const status = async (r: Promise<JsonResponse>): Promise<{ status: number; json: unknown }> => {
    const { status, json } = await r;
    return { status, json };
  };
  return {
    postJson: (url, body) => status(send({ url, body })),
    getJson: (url) => status(send({ url }, POLL_TIMEOUT_MS)),
    getBase64: async (url) => {
      const r = await send({ url });
      return { status: r.status, base64: r.base64() };
    },
    postBytes: (url, body, contentType) => status(send({ url, body, contentType })),
    sleep: (ms) => new Promise((resolve) => { realClock.setTimeout(resolve, ms); }),
    now: () => Date.now(),
    openProgress: openTextSocket,
  };
}
