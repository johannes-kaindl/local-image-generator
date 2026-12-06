// vendored from obsidian-kit@0.136.0, src/apps/local-image-generator/obsidian/png.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { Crop } from "../../../kit/crop";
import { bytesToBase64 } from "../../../kit/data-url";
import { drawCroppedImage } from "../../../kit-obsidian/image-crop";
import { encodeCanvas, openRasterCanvas } from "../../../kit-obsidian/raster-canvas";
// RGBA → PNG über den nativen Canvas (keine Encoder-Dependency) für die eingebaute Engine;
// der Server liefert fertiges PNG, dort bleibt nur der Decode nötig. Fläche und Kodierung sind der Kit-Baustein `raster-canvas`
// (Fehler als Wert); der Vertrag der Engine ist „dataUrl oder Wurf“, deshalb wirft diese Hülle.
export async function rgbaToDataUrl(rgba: Uint8ClampedArray, w: number, h: number): Promise<string> {
  const opened = openRasterCanvas(w, h);
  if (!opened.ok) throw new Error(opened.detail);
  // Frische Kopie: garantiert einen plain-ArrayBuffer-Puffer (ImageData akzeptiert
  // unter TS' generischem ArrayBuffer-Typing kein Uint8ClampedArray<ArrayBufferLike>).
  opened.ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
  const png = await encodeCanvas(opened.canvas, { format: "png" });
  if (!png.ok) throw new Error(png.detail);
  return `data:${png.mime};base64,${bytesToBase64(png.bytes)}`;
}

/** Der Base64-Teil einer dataUrl, ohne `data:<mime>;base64,`-Praefix — genau die Form, die
 *  die A1111-API in `init_images` erwartet und die die Provider-API als `initImage` nimmt. */
export function base64OfDataUrl(dataUrl: string): string {
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

/** Nackte Base64 (PNG/JPEG/WebP) → CHW-Float32 [-1,1] in Zielgroesse. Ohne `crop` zentriertes
 *  Quadrat der kuerzeren Seite (Center-Crop-Cover, kein Verzerren), mit `crop` der gewaehlte
 *  Bereich (quadratisch in Bildpunkten, siehe `vendor/kit/crop.ts`). Gezeichnet wird ueber das Kit-Modul `image-crop` (createImageBitmap statt
 *  <img src=data:...>: der Blob wird am INHALT erkannt, nicht an einem behaupteten MIME-Typ — initImageData traegt keinen). */
export async function decodeInitImage(base64: string, size: number, crop: Crop | null = null): Promise<Float32Array> {
  // Ausschnitt zeichnen (Kit `image-crop`: Base64 → Bitmap am Inhalt erkannt → Canvas `size`×`size`); hier bleibt die Tensor-Umwandlung.
  const canvas = await drawCroppedImage(base64, crop, size, size);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d context unavailable");
  const { data } = ctx.getImageData(0, 0, size, size);
  const px = size * size;
  const out = new Float32Array(3 * px);
  for (let i = 0; i < px; i++) {
    out[i] = (data[i * 4]! / 255) * 2 - 1;
    out[px + i] = (data[i * 4 + 1]! / 255) * 2 - 1;
    out[2 * px + i] = (data[i * 4 + 2]! / 255) * 2 - 1;
  }
  return out;
}
