/**
 * Aufnahmen fuer die Store-Bilder und den README-Clip: eingebaute Engine (SD-Turbo), dunkel, nur Desktop.
 * Vertrag: `docs/images/README.md` § Store listing. Die README-Bilder bleiben bei `shots.ts`.
 * Gemeinsame Schritte (dunkel, Fenstermass, Herkunft, Bild samt JSON, Sequenz): `tools/obsidian-cdp/` im Dach.
 *
 * ```bash
 * npm run build && npm run shots -- --setup
 * # Zweitinstanz mit eigenem Profil und Port starten, Lock holen (Kopf von `shots.ts`), Arbeitsbaum committet
 * npm run listing -- --port <port> [--only probe | ergebnis,vorher,... | stil-erzeugen]
 * ```
 *
 * Jedes Bild ist ein echtes Ergebnis des Plugins. `scripts/mock-assets.mjs` ist trotz des Namens nur ein
 * Dateiserver fuer die eigene Modellkonversion unter `dist-assets/`; das Plugin prueft jede Datei per SHA-256.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process, { argv, cwd, env, execPath, exit } from "node:process";

import { type Cdp, attachTo, bereiteInstanzVor, closeExtraLeaves, openExisting, requireVisible, setPluginSetting } from "../../../tools/obsidian-cdp/cdp.js";
import { bereichSetzen, dunkelBereit, herkunftAus, nimmMotiv, sequenzSchrift, type Herkunft, type Motiv } from "../../../tools/obsidian-cdp/listing.js";
import type { Schritt } from "../../../tools/obsidian-cdp/sequenz.js";
import { aufnehmen, ergebnisSchreiben } from "../../../tools/obsidian-cdp/sequenz-aufnahme.js";
import { capture, setWindowSize, type Rect } from "../../../tools/obsidian-cdp/shot.js";
import { stagingVaultDir } from "../../../tools/obsidian-cdp/vault.js";

const PLUGIN_ID = "local-image-generator";
const REPO_NAME = "local-image-generator";
const OUT_DIR = "out/listing";
const DATEN = "docs/images/fixture/listing/motive.json";
const NOTIZ_IM_HINTERGRUND = "Field-notes.md";
const SEQUENZ = "stil-erzeugen";
/**
 * Sequenz, in CSS-Pixeln: `breite` der Seitenleiste, `hoehe` des Ausschnitts (Reiter bis Unterkante des Panels, ohne den Leerraum darunter).
 * Bei 430 passt `Sketch…` mit in die Zeile von `Reference` und `Choose…` (rechnerisch ab rund 408); das spart die rund 37 px, die bei 360 die
 * Leerzeile "Enter a prompt and press Generate." unten durchgeschnitten haben. Der Ausschnitt ist dann rund 406 breit (Grenze 438).
 */
const CLIP_BLATT = { breite: 430, hoehe: 408 };
/** Seitenleiste je Standbild. 280: ein Bildausschnitt bleibt unter 507 Aufnahmepixeln (Kasten `vorher-nachher`). */
const LEISTE_ERGEBNIS = 320;
const LEISTE_BILD = 280;
const LEISTE_HOEHE = 800;
const DOWNLOAD_FRIST_MS = 10 * 60_000;
const BILD_FRIST_MS = 4 * 60_000;

interface Vorgabe { prompt: string; stil: string | null; saat: number }
interface Daten { motive: Record<string, Vorgabe>; probe_saaten: Record<string, number[]> }
interface Lauf { notiz: string; bild: string; dataUrl: string }

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const flag = (name: string): string | undefined => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const daten = (): Daten => JSON.parse(readFileSync(join(cwd(), DATEN), "utf-8")) as Daten;
const vorgabe = (name: string): Vorgabe => {
  const v = daten().motive[name];
  if (!v) throw new Error(`${DATEN}: Motiv ${name} fehlt`);
  return v;
};
const PLUGIN = `app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]`;

/** Warten im Treiber, nicht im Renderer: jeder Aufruf bleibt kurz. Wirft nach der Frist. */
async function warte(cdp: Cdp, ausdruck: string, was: string, frist = 15_000, takt = 200): Promise<void> {
  const ende = Date.now() + frist;
  while (Date.now() < ende) {
    if (await cdp.evaluate<boolean>(`return !!(${ausdruck});`)) return;
    await sleep(takt);
  }
  throw new Error(`${was}: nach ${Math.round(frist / 1000)} s nicht eingetreten`);
}

/** Ein Mausklick wie von Hand. Liegt die Mitte des Ziels ausserhalb des Fensters oder unter etwas anderem, ginge er ins Leere: dann sofort rot. */
async function klickAuf(cdp: Cdp, ausdruck: string, was: string): Promise<{ x: number; y: number }> {
  const p = await cdp.evaluate<{ x: number; y: number; trifft: boolean; statt: string; fenster: string } | null>(`
    const e = ${ausdruck}; if (!e || e.disabled) return null;
    const r = e.getBoundingClientRect(); if (r.width <= 1) return null;
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    const oben = document.elementFromPoint(x, y);
    return { x, y, trifft: !!oben && e.contains(oben), statt: oben ? String(oben.className || oben.tagName) : "nichts (ausserhalb des Fensters)", fenster: window.innerWidth + " × " + window.innerHeight };
  `);
  if (!p) throw new Error(`${was}: Klickziel fehlt oder ist gesperrt`);
  if (!p.trifft) throw new Error(`${was}: Klick bei ${Math.round(p.x)}/${Math.round(p.y)} traefe das Ziel nicht (dort liegt: ${p.statt}; Fenster ${p.fenster})`);
  const m = { x: p.x, y: p.y, button: "left", clickCount: 1 };
  await cdp.send("Input.dispatchMouseEvent", { ...m, type: "mouseMoved", button: "none" });
  await cdp.send("Input.dispatchMouseEvent", { ...m, type: "mousePressed" });
  await cdp.send("Input.dispatchMouseEvent", { ...m, type: "mouseReleased" });
  return p;
}

const zeigerWeg = (cdp: Cdp): Promise<unknown> => cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1, buttons: 0 });

const BLATT = `app.workspace.getLeavesOfType(${JSON.stringify(PLUGIN_ID)})[0]`;
const PANEL = `${BLATT}.view.contentEl`;
const im = (selektor: string): string => `${PANEL}.querySelector(${JSON.stringify(selektor)})`;
const chip = (name: string): string => `[...${PANEL}.querySelectorAll(".lig-chip")].find((e) => e.textContent.trim() === ${JSON.stringify(name)})`;

/** Seitenleiste mit dem Generate-Reiter auf genau `breite` × `hoehe` CSS-Pixel, danach liegt der Fokus wieder in der Notiz (`Insert` ist dann aktiv). */
async function leiste(cdp: Cdp, breite: number, hoehe: number): Promise<void> {
  await setWindowSize(cdp, 1200, hoehe + 90);
  if (!(await openExisting(cdp, NOTIZ_IM_HINTERGRUND, "source"))) throw new Error(`${NOTIZ_IM_HINTERGRUND} fehlt im Vault`);
  await cdp.evaluate(`app.commands.executeCommandById(${JSON.stringify(`${PLUGIN_ID}:open`)}); return true;`);
  await warte(cdp, `${BLATT} && ${im(".lig-prompt")}`, "Panel offen");
  await cdp.evaluate(`
    app.workspace.rightSplit.expand();
    app.workspace.setActiveLeaf(${BLATT}, { focus: true });
    for (let i = 0; i < 4; i++) {
      const ist = ${PANEL}.getBoundingClientRect().width;
      const jetzt = app.workspace.rightSplit.containerEl.getBoundingClientRect().width;
      if (Math.abs(ist - ${breite}) < 1) break;
      app.workspace.rightSplit.setSize(jetzt + ${breite} - ist);
      await new Promise((r) => setTimeout(r, 400));
    }
    const tab = [...document.querySelectorAll(".okit-hub-tab")].find((t) => t.textContent.includes("Generate"));
    tab?.click();
    return true;
  `);
  await bereichSetzen(cdp, breite, hoehe);
  await cdp.evaluate(`app.workspace.setActiveLeaf(app.workspace.getMostRecentLeaf(app.workspace.rootSplit), { focus: true }); await new Promise((r) => setTimeout(r, 300)); return true;`);
}

const ROLLER = `${PANEL}.querySelector(".okit-hub-panel:not(.is-hidden)")`;

/**
 * Das Panel wie mit dem Rad so weit rollen, dass alles aus `muss` ganz sichtbar ist. Mit `sauber` darf dabei kein Knopf und keine Beschriftung
 * am Rand durchgeschnitten sein; gibt es keine solche Stellung, endet der Lauf rot und nennt, was angeschnitten waere.
 * Mit `bleiben` gilt die jetzige Stellung, wenn sie schon passt (sonst spraenge die Sequenz).
 */
async function rollen(cdp: Cdp, muss: string[], sauber: boolean, bleiben = false): Promise<void> {
  const r = await cdp.evaluate<{ ok: boolean; rest: string[] }>(`
    const s = ${ROLLER};
    const muss = ${JSON.stringify(muss)}.map((q) => s.querySelector(q));
    if (muss.some((e) => !e)) return { ok: false, rest: ["Element fehlt"] };
    let rest = ["nichts passt"];
    const stellen = ${bleiben} ? [s.scrollTop] : [];
    for (let y = 0; y <= s.scrollHeight - s.clientHeight + 1; y += 2) stellen.push(y);
    for (const y of stellen) {
      s.scrollTop = y;
      const b = s.getBoundingClientRect();
      if (!muss.every((e) => { const q = e.getBoundingClientRect(); return q.top >= b.top - 1 && q.bottom <= b.bottom + 1; })) continue;
      const schnitt = !${sauber} ? [] : [...s.querySelectorAll("button, .lig-label, .lig-status-text, .lig-model-info, .lig-empty > div, textarea, input")].filter((e) => {
        const q = e.getBoundingClientRect();
        return q.height > 1 && ((q.top < b.top - 1 && q.bottom > b.top + 1) || (q.top < b.bottom - 1 && q.bottom > b.bottom + 1));
      }).map((e) => e.textContent.trim() || e.className);
      if (schnitt.length === 0) { await new Promise((w) => setTimeout(w, 300)); return { ok: true, rest: [] }; }
      rest = schnitt;
    }
    return { ok: false, rest };
  `);
  if (!r.ok) throw new Error(`keine Rollstellung mit ${muss.join(", ")} ganz im Fenster: ${r.rest.join(", ")}`);
}

const stilGewaehlt = (name: string): string => `${chip(name)}?.classList.contains("is-active")`;

/** Chip klicken (rollt ihn vorher ins Sichtbare) und pruefen, dass das Panel den Stil als gewaehlt zeigt. */
async function stilWaehlen(cdp: Cdp, name: string, klick: () => Promise<unknown>): Promise<void> {
  await rollen(cdp, [".lig-chips"], false, true);
  await klick();
  await warte(cdp, stilGewaehlt(name), `Stil ${name} ist nach dem Klick nicht gewaehlt`, 3_000, 50);
}

/** `Generate` klicken und pruefen, dass der Lauf wirklich begonnen hat (oder schon ein Bild da ist). */
async function starten(cdp: Cdp, klick: () => Promise<unknown>): Promise<void> {
  await klick();
  await warte(cdp, `${PLUGIN}.state.run.kind !== "idle" || ${PLUGIN}.state.image !== null`, "Generate wurde geklickt, aber keine Erzeugung laeuft", 5_000, 50);
}

/** Vorheriges Ergebnis wegnehmen und Prompt, Stil und Seed wie ein Nutzer setzen. */
async function eintragen(cdp: Cdp, v: Vorgabe, mitStil: boolean): Promise<void> {
  await cdp.evaluate(`
    ${PLUGIN}.state.image = null;
    ${im(".lig-image")}.removeAttribute("src");
    const feld = ${im(".lig-prompt:not(.lig-negative)")};
    feld.value = ${JSON.stringify(v.prompt)};
    feld.dispatchEvent(new Event("input", { bubbles: true }));
    const saat = ${im(".lig-seed")};
    saat.value = ${JSON.stringify(String(v.saat))};
    saat.dispatchEvent(new Event("input", { bubbles: true }));
    feld.blur(); saat.blur();
    return true;
  `);
  if (v.stil !== null && mitStil) await stilWaehlen(cdp, v.stil, () => klickAuf(cdp, chip(v.stil as string), `Chip ${v.stil}`));
  await zeigerWeg(cdp);
  await sleep(300);
}

const promptIm = (cdp: Cdp): Promise<string> => cdp.evaluate<string>(`return ${im(".lig-prompt:not(.lig-negative)")}.value;`);
const NEUES_BILD = `(() => { const i = ${im(".lig-image")}; return i && i.src.startsWith("data:image/png") && i.complete && i.naturalWidth > 0 && ${PLUGIN}.state.image !== null && ${PLUGIN}.state.run.kind === "idle"; })()`;

async function aufBildWarten(cdp: Cdp): Promise<void> {
  const ende = Date.now() + BILD_FRIST_MS;
  while (Date.now() < ende) {
    const s = await cdp.evaluate<{ fertig: boolean; fehler: string }>(`const r = ${PLUGIN}.state.run; return { fertig: ${NEUES_BILD}, fehler: r.kind === "error" ? String(r.message) : "" };`);
    if (s.fehler) throw new Error(`Lauf gescheitert: ${s.fehler}`);
    if (s.fertig) return;
    await sleep(500);
  }
  throw new Error("kein Bild innerhalb der Frist");
}

/** Echte Groesse und nicht einfarbig; die eingebaute Engine lieferte bei einem Praezisionsfehler schon ein still schwarzes Bild. */
async function bildPruefen(cdp: Cdp): Promise<void> {
  const m = await cdp.evaluate<{ b: number; h: number; streuung: number; farben: number }>(`
    const img = ${im(".lig-image")};
    const c = document.createElement("canvas"); c.width = 64; c.height = 64;
    const g = c.getContext("2d"); g.drawImage(img, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data;
    const l = []; const farben = new Set();
    for (let i = 0; i < d.length; i += 4) { l.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); farben.add((d[i] >> 3) + "," + (d[i + 1] >> 3) + "," + (d[i + 2] >> 3)); }
    const mittel = l.reduce((a, b) => a + b, 0) / l.length;
    return { b: img.naturalWidth, h: img.naturalHeight, streuung: Math.sqrt(l.reduce((a, b) => a + (b - mittel) ** 2, 0) / l.length), farben: farben.size };
  `);
  if (m.b !== 512 || m.h !== 512) throw new Error(`Bild ist ${m.b} × ${m.h} statt 512 × 512`);
  if (m.streuung < 10 || m.farben < 50) throw new Error(`Bild ist nahezu einfarbig (Streuung ${m.streuung.toFixed(1)}, ${m.farben} Farben)`);
}

/** `Create` mit "Image + note" wie ein Nutzer; die Notiz muss Prompt und Seed tragen und auf eine vorhandene PNG zeigen. */
async function notizPruefen(cdp: Cdp, prompt: string, saat: number): Promise<Lauf> {
  const vorher = await cdp.evaluate<string[]>("return app.vault.getFiles().map((f) => f.path);");
  await rollen(cdp, [".lig-actions"], false, true);
  await klickAuf(cdp, `[...${PANEL}.querySelectorAll(".lig-actions button")].find((e) => e.textContent.trim() === "Create")`, "Create");
  await zeigerWeg(cdp);
  const neu = `app.vault.getFiles().filter((f) => !${JSON.stringify(vorher)}.includes(f.path))`;
  await warte(cdp, `${neu}.some((f) => f.extension === "md" && app.metadataCache.getFileCache(f)?.frontmatter?.seed !== undefined)`, "Ergebnis-Notiz");
  const n = await cdp.evaluate<{ notiz: string; bild: string | null; prompt: string; saat: number; groesse: number; dataUrl: string }>(`
    const dateien = ${neu};
    const notiz = dateien.find((f) => f.extension === "md");
    const fm = app.metadataCache.getFileCache(notiz).frontmatter;
    const bild = dateien.find((f) => f.extension === "png");
    return { notiz: notiz.path, bild: bild?.path ?? null, prompt: String(fm.prompt), saat: Number(fm.seed), groesse: bild?.stat.size ?? 0, dataUrl: ${PLUGIN}.state.image.dataUrl };
  `);
  if (n.prompt !== prompt) throw new Error(`Notiz traegt den Prompt ${JSON.stringify(n.prompt)} statt ${JSON.stringify(prompt)}`);
  if (n.saat !== saat) throw new Error(`Notiz traegt den Seed ${n.saat} statt ${saat}`);
  if (!n.bild || n.groesse < 10_000) throw new Error("zur Notiz fehlt die Bilddatei");
  return { notiz: n.notiz, bild: n.bild, dataUrl: n.dataUrl };
}

/** Ein Lauf ueber das Panel, geprueft an Bild und Notiz. Stil-Woerter kommen ueber den Chip in den Prompt. */
async function erzeuge(cdp: Cdp, v: Vorgabe): Promise<Lauf> {
  await eintragen(cdp, v, true);
  const prompt = await promptIm(cdp);
  if (v.stil !== null && prompt === v.prompt) throw new Error(`Chip ${v.stil} hat den Prompt nicht veraendert`);
  await rollen(cdp, [".lig-generate"], false, true);
  await starten(cdp, () => klickAuf(cdp, im(".lig-generate"), "Generate"));
  await zeigerWeg(cdp);
  await aufBildWarten(cdp);
  await bildPruefen(cdp);
  return notizPruefen(cdp, prompt, v.saat);
}

/** Notizen und Bilder eines Laufs wieder entfernen, damit der Vault wie nach `--setup` steht. */
async function aufraeumen(cdp: Cdp, fixture: string[]): Promise<void> {
  await cdp.evaluate(`
    for (const f of app.vault.getFiles()) if (!${JSON.stringify(fixture)}.includes(f.path)) await app.vault.delete(f);
    const p = ${PLUGIN}; p.settings.history = []; await p.saveSettings(); p.state.image = null;
    document.querySelectorAll(".notice").forEach((n) => n.remove());
    return true;
  `);
}

const rechteck = (cdp: Cdp, selektor: string): Promise<Rect | null> =>
  cdp.evaluate<Rect | null>(`const r = ${im(selektor)}?.getBoundingClientRect(); return r && r.width > 1 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;`);

/** Nur das Bild, so gross wie im Panel. */
const nurBild = (name: string): Motiv<Cdp> => ({
  name, mobil: false, hauptstelle: ".lig-panel .lig-label",
  async run(cdp) {
    await leiste(cdp, LEISTE_BILD, LEISTE_HOEHE);
    await erzeuge(cdp, vorgabe(name === "vorher" ? "lighthouse" : name === "nachher" ? "lighthouse-watercolor" : name));
    await rollen(cdp, [".lig-image"], false);
    return rechteck(cdp, ".lig-image");
  },
});

const MOTIVE: Motiv<Cdp>[] = [
  {
    // Bild samt Knoepfen: Prompt und ganzes Bild passen bei Seitenleistenbreite nicht in denselben Kasten (652 × 680).
    name: "ergebnis", mobil: false, hauptstelle: ".lig-panel .lig-actions button",
    async run(cdp) {
      await leiste(cdp, LEISTE_ERGEBNIS, LEISTE_HOEHE);
      await erzeuge(cdp, vorgabe("lighthouse"));
      await rollen(cdp, [".lig-card"], false);
      return cdp.evaluate<Rect | null>(`
        const blatt = ${PANEL}.getBoundingClientRect();
        const karte = ${im(".lig-card")}.getBoundingClientRect();
        const status = ${im(".lig-status")}.getBoundingClientRect();
        const oben = karte.top - 10;
        // Mindestens so hoch wie der Kasten es verlangt (Hoehe >= 1.043 × Breite), nie mitten durch die Statuszeile.
        let unten = Math.max(karte.bottom + 10, oben + Math.ceil(blatt.width * 1.06));
        if (unten > status.top && unten < status.bottom + 8) unten = status.bottom + 8;
        if (oben < blatt.top || unten > window.innerHeight) return null;
        return { x: blatt.x, y: oben, width: blatt.width, height: unten - oben };
      `);
    },
  },
  nurBild("vorher"),
  nurBild("nachher"),
  {
    name: "bedienung", mobil: false, hauptstelle: ".workspace-leaf.mod-active .metadata-property-value",
    async run(cdp) {
      await leiste(cdp, LEISTE_ERGEBNIS, LEISTE_HOEHE);
      const lauf = await erzeuge(cdp, vorgabe("lighthouse"));
      if (!(await openExisting(cdp, lauf.notiz, "preview"))) return null;
      await cdp.evaluate(`app.vault.setConfig("propertiesInDocument", "visible"); app.workspace.rightSplit.collapse(); await new Promise((r) => setTimeout(r, 800)); return true;`);
      await closeExtraLeaves(cdp);
      const box = await bereichSetzen(cdp, 420, 560);
      const v = vorgabe("lighthouse");
      await warte(cdp, `(() => { const el = app.workspace.activeLeaf.view.contentEl; const t = el.querySelector(".metadata-container")?.innerText + " " + [...el.querySelectorAll(".metadata-container input")].map((i) => i.value).join(" "); const img = el.querySelector(".markdown-preview-view img"); return t.includes(${JSON.stringify(v.prompt)}) && t.includes(${JSON.stringify(String(v.saat))}) && img && img.naturalWidth === 512; })()`, "Properties und Bild in der Notiz");
      await zeigerWeg(cdp);
      return box;
    },
  },
  nurBild("sumie"),
  nurBild("watercolor"),
  nurBild("photo"),
  nurBild("oil"),
];

/** Je Motiv vier Seeds nebeneinander in einem Bogen (`probe.png`, `probe.json`); ausgewaehlt wird von Hand in `motive.json`. */
async function probe(cdp: Cdp, fixture: string[]): Promise<string> {
  const d = daten();
  const zeilen = [
    { motiv: "lighthouse", saaten: "lighthouse" }, { motiv: "lighthouse-watercolor", saaten: "lighthouse" },
    ...["sumie", "watercolor", "photo", "oil"].map((m) => ({ motiv: m, saaten: m })),
  ];
  await leiste(cdp, LEISTE_ERGEBNIS, LEISTE_HOEHE);
  const zellen: { zeile: number; spalte: number; motiv: string; saat: number; dataUrl: string }[] = [];
  const offen: string[] = [];
  for (const [zeile, z] of zeilen.entries()) {
    for (const [spalte, saat] of (d.probe_saaten[z.saaten] ?? []).entries()) {
      try {
        const lauf = await erzeuge(cdp, { ...vorgabe(z.motiv), saat });
        zellen.push({ zeile, spalte, motiv: z.motiv, saat, dataUrl: lauf.dataUrl });
        console.log(`      · ${z.motiv} ${saat}`);
      } catch (e) {
        offen.push(`${z.motiv} ${saat}: ${(e as Error).message}`);
      }
      await aufraeumen(cdp, fixture);
    }
  }
  if (offen.length > 0) throw new Error(`Probe unvollstaendig, kein Bogen: ${offen.join(" | ")}`);
  const bogen = await cdp.evaluate<string>(`
    const zellen = ${JSON.stringify(zellen)};
    const k = 384, t = 32;
    const c = document.createElement("canvas"); c.width = 4 * k; c.height = ${zeilen.length} * (k + t);
    const g = c.getContext("2d"); g.fillStyle = "#1e1e1e"; g.fillRect(0, 0, c.width, c.height);
    g.font = "20px sans-serif"; g.fillStyle = "#fff";
    for (const z of zellen) {
      const img = new Image(); img.src = z.dataUrl; await img.decode();
      const x = z.spalte * k, y = z.zeile * (k + t);
      g.fillText(z.motiv + "  " + z.saat, x + 8, y + 23);
      g.drawImage(img, x, y + t, k, k);
    }
    return c.toDataURL("image/png");
  `);
  mkdirSync(join(cwd(), OUT_DIR), { recursive: true });
  const pfad = join(OUT_DIR, "probe.png");
  writeFileSync(pfad, Buffer.from(bogen.split(",")[1] as string, "base64"));
  writeFileSync(join(OUT_DIR, "probe.json"), `${JSON.stringify(zellen.map(({ motiv, saat }) => ({ ...vorgabe(motiv), motiv, saat })), null, 2)}\n`);
  return `${zellen.length} Bilder -> ${pfad}`;
}

async function liegtIn(cdp: Cdp, box: Rect, selektor: string): Promise<void> {
  const r = await rechteck(cdp, selektor);
  if (!r || r.x < box.x - 1 || r.y < box.y - 1 || r.x + r.width > box.x + box.width + 1 || r.y + r.height > box.y + box.height + 1) {
    throw new Error(`${selektor} liegt nicht ganz im Ausschnitt (${JSON.stringify(r)} in ${JSON.stringify(box)})`);
  }
}

/** Reiter bis Unterkante des Panels: das ist im Clip das Fenster. */
const clipRect = (cdp: Cdp): Promise<Rect> =>
  cdp.evaluate<Rect>(`const oben = ${PANEL}.querySelector(".okit-hub-tab").getBoundingClientRect().top; const r = ${ROLLER}.getBoundingClientRect(); return { x: r.x, y: oben, width: r.width, height: r.bottom - oben };`);

/** Die Seitenleiste so hoch machen, dass Reiter und Panel zusammen `CLIP_BLATT.hoehe` sind; der Innenabstand darunter zaehlt nicht mit. */
async function clipLeiste(cdp: Cdp): Promise<Rect> {
  await leiste(cdp, CLIP_BLATT.breite, CLIP_BLATT.hoehe);
  const aussen = await cdp.evaluate<number>(`return ${PANEL}.getBoundingClientRect().height;`);
  const rand = Math.round(aussen - (await clipRect(cdp)).height);
  await leiste(cdp, CLIP_BLATT.breite, CLIP_BLATT.hoehe + rand);
  const box = await clipRect(cdp);
  if (Math.abs(box.height - CLIP_BLATT.hoehe) > 2 || box.width > 438) throw new Error(`Clipfenster ist ${Math.round(box.width)} × ${Math.round(box.height)} statt hoechstens 438 × ${CLIP_BLATT.hoehe}`);
  return box;
}

/** Messwert fuers Log: wie viel Platz Prompt bis Status brauchen und wie viel das Panel hat. */
async function hoeheMessen(cdp: Cdp): Promise<void> {
  const m = await cdp.evaluate<{ braucht: number; hat: number }>(`return { braucht: Math.round(${im(".lig-status")}.getBoundingClientRect().bottom - ${im(".lig-prompt:not(.lig-negative)")}.getBoundingClientRect().top), hat: Math.round(${ROLLER}.clientHeight) };`);
  console.log(`      · Prompt bis Status ${m.braucht} px, Panel ${m.hat} px`);
}

/** Stil waehlen, Generate, Wartezeit, fertiges Bild. Die Wartezeit misst der Renderer vom Klick bis zum Bild. */
async function sequenz(cdp: Cdp, herkunft: Herkunft, fixture: string[]): Promise<string> {
  const v = vorgabe("lighthouse-watercolor");
  if (v.stil === null) throw new Error("die Sequenz braucht einen Stil");
  await clipLeiste(cdp);
  // Aufwaermlauf: sonst misst die Sequenz das einmalige Laden in die GPU mit.
  await erzeuge(cdp, vorgabe("lighthouse"));
  await aufraeumen(cdp, fixture);
  const box = await clipLeiste(cdp);
  await eintragen(cdp, v, false);
  await rollen(cdp, [".lig-chips", ".lig-generate"], true);
  await liegtIn(cdp, box, ".lig-generate");
  // Die Leerzeile steht bis zum Klick unten im Fenster und darf nicht durchgeschnitten sein.
  await liegtIn(cdp, box, ".lig-empty > div");
  const leer = await rechteck(cdp, ".lig-empty > div") as Rect;
  console.log(`      · Ausschnitt ${Math.round(box.width)} × ${Math.round(box.height)}, unter der Leerzeile ${Math.round(box.y + box.height - leer.y - leer.height)} px`);
  const klicks: { key: string; x: number; y: number }[] = [];
  const klick = async (key: string, ausdruck: string): Promise<void> => {
    const p = await klickAuf(cdp, ausdruck, key);
    klicks.push({ key, x: Number(((p.x - box.x) / box.width).toFixed(4)), y: Number(((p.y - box.y) / box.height).toFixed(4)) });
    await zeigerWeg(cdp);
  };
  const schritte: Schritt[] = [
    { key: v.stil, kind: "key", target: "chips", halt: 0.6, aktion: async () => {
      await stilWaehlen(cdp, v.stil as string, () => klick(v.stil as string, chip(v.stil as string)));
      await warte(cdp, `${im(".lig-prompt:not(.lig-negative)")}.value !== ${JSON.stringify(v.prompt)}`, "Stil im Prompt");
    } },
    { key: "Generate", kind: "key", target: "generate", halt: 0, aktion: async () => {
      await cdp.evaluate(`
        window.__listing = { t0: 0, t1: 0 };
        ${im(".lig-generate")}.addEventListener("click", () => { window.__listing.t0 = performance.now(); }, { once: true, capture: true });
        const uhr = window.setInterval(() => { if (${NEUES_BILD}) { window.__listing.t1 = performance.now(); window.clearInterval(uhr); } }, 50);
        return true;
      `);
      if (!(await cdp.evaluate<boolean>(`return !!${stilGewaehlt(v.stil as string)};`))) throw new Error(`Stil ${v.stil} ist vor Generate nicht gewaehlt`);
      await starten(cdp, () => klick("Generate", im(".lig-generate")));
    } },
    { key: "laeuft", kind: "key", target: "status", halt: 0, aktion: async () => {
      await warte(cdp, `/Starting|Loading|Generating/.test(${im(".lig-status-text")}.textContent)`, "Statuszeile waehrend des Laufs", 20_000, 50);
      await hoeheMessen(cdp);
      await rollen(cdp, [".lig-generate", ".lig-status"], true, true);
      await liegtIn(cdp, box, ".lig-status");
    } },
    { key: "Bild", kind: "key", target: "bild", halt: 0.6, aktion: async () => {
      await aufBildWarten(cdp);
      await rollen(cdp, [".lig-image"], true);
      await liegtIn(cdp, box, ".lig-image");
    } },
  ];
  const dpr = await cdp.evaluate<number>("return window.devicePixelRatio;");
  const herk: Record<string, unknown> = { ...herkunft, license: "AGPL-3.0-or-later", theme: "Standard dunkel (Obsidian)", inhalt: `${v.prompt} + ${v.stil}, Seed ${v.saat}, SD-Turbo (Stability AI Community License)`, klicks };
  const ergebnis = await aufnehmen(cdp, SEQUENZ, schritte, { outDir: join(OUT_DIR, SEQUENZ), modus: "schritt", clip: box, scale: 2 / dpr, anschlag: 0.1, vorhalt: 0.8, herkunft: herk });
  const wartezeit_ms = await cdp.evaluate<number>("return Math.round(window.__listing.t1 - window.__listing.t0);");
  if (!(wartezeit_ms > 500)) throw new Error(`Wartezeit nicht gemessen (${wartezeit_ms} ms)`);
  await bildPruefen(cdp);
  const schrift = await sequenzSchrift(cdp, ".lig-panel .lig-label", ergebnis.pixel_je_css);
  await notizPruefen(cdp, await promptIm(cdp), v.saat);
  const wo = ergebnisSchreiben(join(OUT_DIR, SEQUENZ), { ...ergebnis, ...schrift, wartezeit_ms, herkunft: { ...herk, wartezeit_ms } } as typeof ergebnis);
  return `${wo} · Wartezeit ${(wartezeit_ms / 1000).toFixed(1)} s`;
}

/** Der Dateiserver fuer `dist-assets/` als Kindprozess; er endet mit dem Treiber, auch bei Fehler oder Signal. */
async function dateiserver(): Promise<{ url: string; ende: () => void }> {
  const port = Number(env.MOCK_ASSETS_PORT ?? 7862);
  const url = `http://127.0.0.1:${port}`;
  const kind: ChildProcess = spawn(execPath, [join(cwd(), "scripts/mock-assets.mjs")], { env: { ...env, MOCK_ASSETS_PORT: String(port) }, stdio: "ignore" });
  const ende = (): void => { if (kind.exitCode === null) kind.kill("SIGTERM"); };
  process.on("exit", ende);
  for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => { ende(); exit(130); });
  for (let i = 0; i < 40; i++) {
    await sleep(150);
    if (kind.exitCode !== null) throw new Error(`Dateiserver endete sofort (Port ${port} belegt?)`);
    const ok = await fetch(`${url}/sd-turbo/tokenizer/merges.txt`).then(async (r) => { await r.arrayBuffer(); return r.ok; }, () => false);
    if (ok) return { url, ende };
  }
  ende();
  throw new Error(`Dateiserver antwortet nicht auf ${url} (dist-assets/ vorhanden?)`);
}

/** Modell ueber den Knopf des Panels laden, Quelle ist der lokale Dateiserver. */
async function modellBereit(cdp: Cdp): Promise<void> {
  const bereit = `${PLUGIN}.state.engine.kind === "ready"`;
  await leiste(cdp, LEISTE_ERGEBNIS, LEISTE_HOEHE);
  await warte(cdp, `${PLUGIN}.state.engine.kind !== "gpu-checking"`, "GPU-Pruefung", 30_000);
  if (await cdp.evaluate<boolean>(`return ${bereit};`)) return;
  const server = await dateiserver();
  const quelle = await cdp.evaluate<string>(`return ${PLUGIN}.settings.assetBaseUrl;`);
  try {
    await setPluginSetting(cdp, PLUGIN_ID, "assetBaseUrl", server.url);
    await klickAuf(cdp, `[...${PANEL}.querySelectorAll(".lig-empty button")].find((e) => /download/i.test(e.textContent))`, "Download model");
    const ende = Date.now() + DOWNLOAD_FRIST_MS;
    for (;;) {
      const s = await cdp.evaluate<{ kind: string; message?: string }>(`return ${PLUGIN}.state.engine;`);
      if (s.kind === "ready") break;
      if (s.kind === "error" || s.kind === "gpu-missing") throw new Error(`Modell nicht geladen: ${s.kind} ${s.message ?? ""}`);
      if (Date.now() > ende) throw new Error(`Modell nach ${DOWNLOAD_FRIST_MS / 60_000} min nicht bereit (${s.kind})`);
      await sleep(2000);
    }
  } finally {
    await setPluginSetting(cdp, PLUGIN_ID, "assetBaseUrl", quelle);
    server.ende();
  }
}

const sha = (pfad: string): string => createHash("sha256").update(readFileSync(pfad)).digest("hex");

async function main(): Promise<void> {
  const namen = ["probe", ...MOTIVE.map((m) => m.name), SEQUENZ];
  if (argv.includes("--list")) { console.log(namen.join("\n")); return; }
  const port = Number(flag("--port"));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("--port <1024-65535> ist Pflicht (Port der eigenen Zweitinstanz), es gibt keinen Standardport.");
  const nur = flag("--only")?.split(",");
  const unbekannt = (nur ?? []).filter((n) => !namen.includes(n));
  if (unbekannt.length > 0) throw new Error(`Unbekanntes Motiv ${unbekannt.join(", ")}; bekannt: ${namen.join(", ")}`);
  // Ohne --only laeuft alles ausser der Seed-Probe.
  const dran = namen.filter((n) => (nur ? nur.includes(n) : n !== "probe"));
  const imVault = join(stagingVaultDir(REPO_NAME), ".obsidian/plugins", PLUGIN_ID, "main.js");
  if (sha(imVault) !== sha(join(cwd(), "main.js"))) throw new Error("Der Vault traegt ein anderes main.js als das Repo (npm run build && npm run shots -- --setup, Instanz neu starten).");

  const cdp = await attachTo("workspace", port, REPO_NAME);
  if (!cdp) throw new Error(`Kein Obsidian-Fenster mit dem Vault "${REPO_NAME}" auf Port ${port}.`);
  let fehler = 0;
  try {
    await requireVisible(cdp);
    console.log(`Instanz: ${(await bereiteInstanzVor(cdp, { pluginIds: [PLUGIN_ID], nurVault: REPO_NAME, sprache: "en" })).hinweis}`);
    const herkunft = await herkunftAus(cdp, cwd(), PLUGIN_ID);
    await cdp.evaluate(`for (const [k, v] of [["showRibbon", false], ["readableLineLength", false], ["showInlineTitle", false]]) app.vault.setConfig(k, v); return true;`);
    await closeExtraLeaves(cdp).catch(() => undefined);
    await dunkelBereit(cdp, { zoom: 1 });
    const fixture = await cdp.evaluate<string[]>("return app.vault.getFiles().map((f) => f.path);");
    await setPluginSetting(cdp, PLUGIN_ID, "createMode", "note");
    await modellBereit(cdp);
    for (const name of dran) {
      try {
        await aufraeumen(cdp, fixture);
        await closeExtraLeaves(cdp).catch(() => undefined);
        if (name === "probe") console.log(`  ✓ ${await probe(cdp, fixture)}`);
        else if (name === SEQUENZ) console.log(`  ✓ ${await sequenz(cdp, herkunft, fixture)}`);
        else console.log(`  ✓ ${await nimmMotiv(cdp, MOTIVE.find((m) => m.name === name) as Motiv<Cdp>, { outDir: OUT_DIR, dichte: 2, herkunft })}`);
      } catch (e) {
        fehler++;
        console.log(`  ✗ ${name}: ${(e as Error).message}`);
        if (env.LISTING_DIAGNOSE) {
          await capture(cdp).then((png) => writeFileSync(join(env.LISTING_DIAGNOSE as string, `${name}-fehler.png`), png)).catch(() => undefined);
        }
      }
    }
    await aufraeumen(cdp, fixture);
  } finally {
    cdp.close();
  }
  if (fehler > 0) throw new Error(`${fehler} Motiv(e) offen`);
  console.log("\nJetzt die Bilder ANSEHEN.");
}

main().then(() => exit(0), (e: Error) => { console.error(e.message); exit(1); });
