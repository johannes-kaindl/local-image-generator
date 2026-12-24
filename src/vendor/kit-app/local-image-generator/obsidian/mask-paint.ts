// vendored from obsidian-kit@0.166.0, src/apps/local-image-generator/obsidian/mask-paint.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Maske für das Inpainting (DrawPad-Brücke 7): der Nutzer übermalt im Zeichenfenster die Stellen der Vorlage, die neu gezeichnet werden sollen. Daraus wird ein PNG
// Weiß auf Schwarz in der Größe der Vorlage. Die Striche kommen aus der Skizze (`drawpad/1`), Farbe und Papier werden hier gesetzt — so gilt dasselbe mit DrawPad und mit
// der Kit-Fläche, unabhängig von der gewählten Stiftfarbe. Nichts wird im Vault abgelegt (`save: false`); die Maske lebt nur im Panel.
import type { App } from "obsidian";
import { rasterizeSvg } from "../../../kit-obsidian/rasterize-svg";
import { requestSketchWithKit } from "../../../kit-obsidian/sketch-host";
import { readSketchSvg, sketchGuardOptions, writeSketchSvg } from "../../../kit/sketch-svg";

export interface MaskOptions {
  /** Plugin-ID des Aufrufers. */
  caller: string;
  /** Die Vorlage, so wie sie an den Server geht (PNG, samt Ausschnitt). */
  template: Uint8Array;
  width: number;
  height: number;
}

/** `null`: abgebrochen oder nichts gemalt. Wirft mit Text, wenn sich die Maske nicht erzeugen lässt. */
export async function paintMask(app: App, o: MaskOptions): Promise<Uint8Array | null> {
  // Die Kit-Fläche öffnet mit breitem Stift (eine Maske ist eine Fläche); DrawPad nimmt die Stift-Einstellung des Nutzers.
  const penWidth = Math.min(200, Math.max(8, Math.round(Math.max(o.width, o.height) / 20)));
  const sketch = await requestSketchWithKit(
    app,
    { caller: o.caller, frame: { width: o.width, height: o.height }, background: { png: o.template }, save: false },
    { style: { width: penWidth } },
  );
  if (sketch === null) return null;
  const read = readSketchSvg(sketch.svg);
  if (!read.ok) throw new Error(read.error.detail);
  if (read.document.strokes.length === 0) return null;
  // Der Rahmen wird erzwungen: ein Anbieter, der ihn nicht in die Datei schreibt, ergäbe sonst eine Maske vom Umfang der Striche.
  const white = writeSketchSvg({
    strokes: read.document.strokes.map((s) => ({ ...s, color: "#ffffff" })),
    frame: { x: 0, y: 0, width: o.width, height: o.height },
    paper: "#000000",
  });
  if (!white.ok) throw new Error(white.error.detail);
  const png = await rasterizeSvg(white.svg, { width: o.width, height: o.height, guard: sketchGuardOptions(white.svg) });
  if (!png.ok) throw new Error(png.detail);
  return png.bytes;
}
