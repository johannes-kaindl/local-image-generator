import { describe, expect, it } from "vitest";
import { buildImageNote } from "../src/core/note";
import type { GenParams } from "../src/core/viewmodel";

const params = (over: Partial<GenParams> = {}): GenParams => ({
  initImage: null, initCrop: null,
  denoising: null,
  prompt: "an apple",
  seed: 199801046,
  steps: 4,
  model: "sd-turbo",
  width: 512,
  height: 512,
  date: "2026-07-16T21:52:43",
  negativePrompt: "",
  cfg: 7,
  ...over,
});

describe("buildImageNote", () => {
  it("baut Frontmatter + Embed", () => {
    expect(buildImageNote(params(), "Art/lig-20260716-215243-s199801046.png")).toBe(
      [
        "---",
        "prompt: an apple",
        "seed: 199801046",
        "steps: 4",
        "cfg: 7",
        "model: sd-turbo",
        "width: 512",
        "height: 512",
        "created: 2026-07-16T21:52:43",
        'image: "[[Art/lig-20260716-215243-s199801046.png]]"',
        "---",
        "",
        "![[Art/lig-20260716-215243-s199801046.png]]",
        "",
      ].join("\n"),
    );
  });

  it("Frontmatter enthält cfg immer, auch bei negativePrompt=''", () => {
    const note = buildImageNote(params(), "x.png");
    expect(note).not.toContain("negative_prompt");
    expect(note).toContain("cfg: 7");
  });

  // C1 (Final-Review 2026-09-06): im comfy-Modus bestimmt das Plugin das CFG NICHT — der
  // Workflow laeuft mit dem Wert, den der Nutzer eingestellt hat. Eine Notiz mit `cfg: 1`
  // waere dieselbe erfundene Angabe, gegen die die Steps-Abweisung gebaut wurde. Der zweite
  // Fall ist die Gegenprobe: ohne ihn waere der Test von "cfg wird NIE geschrieben" nicht
  // unterscheidbar.
  it("laesst cfg bei null weg — und schreibt es bei einer Zahl sehr wohl", () => {
    expect(buildImageNote(params({ cfg: null }), "x.png")).not.toContain("cfg:");
    expect(buildImageNote(params({ cfg: 1 }), "x.png")).toContain("cfg: 1");
  });

  it("Frontmatter enthält negative_prompt nur bei nicht-leerem Wert, direkt nach prompt", () => {
    const note = buildImageNote(params({ negativePrompt: "blurry, low quality" }), "x.png");
    expect(note).toMatch(/prompt: an apple\nnegative_prompt: "blurry, low quality"\nseed:/);
  });

  it("negativePrompt aus reinem Whitespace erzeugt kein negative_prompt-Feld", () => {
    const note = buildImageNote(params({ negativePrompt: "   " }), "x.png");
    expect(note).not.toContain("negative_prompt");
  });

  it("schreibt seed und steps als native Zahlen", () => {
    const note = buildImageNote(params(), "x.png");
    expect(note).toContain("seed: 199801046");
    expect(note).toContain("steps: 4");
  });

  it("quotet einen Prompt mit Doppelpunkt", () => {
    expect(buildImageNote(params({ prompt: "style: sumi-e" }), "x.png")).toContain('prompt: "style: sumi-e"');
  });

  it("quotet einen Prompt mit Wikilink-Klammern", () => {
    expect(buildImageNote(params({ prompt: "see [[note]]" }), "x.png")).toContain('prompt: "see [[note]]"');
  });

  // KORRIGIERT gegenüber Task-Brief: Ein Anführungszeichen MITTEN im Wert löst laut
  // serializeFrontmatter (Task 4, siehe tests/frontmatter.test.ts "lässt Anführungszeichen
  // und Backslashes in der Mitte ungequotet") bewusst KEIN Quoting aus — gültiger
  // YAML-Plain-Scalar. Die Brief-Erwartung 'prompt: "an \"apple\""' widersprach dieser
  // bereits getesteten, dokumentierten Entscheidung; note.ts delegiert das Quoting
  // vollständig an serializeFrontmatter (Step 6 des Briefs), verändert es also nicht.
  it("lässt Anführungszeichen im Prompt ungequotet (gültiger YAML-Plain-Scalar)", () => {
    expect(buildImageNote(params({ prompt: 'an "apple"' }), "x.png")).toContain('prompt: an "apple"');
  });

  it("quotet einen Prompt mit Komma", () => {
    expect(buildImageNote(params({ prompt: "an apple, sumi-e" }), "x.png")).toContain('prompt: "an apple, sumi-e"');
  });

  it("verkraftet einen leeren Prompt", () => {
    expect(buildImageNote(params({ prompt: "" }), "x.png")).toContain("\nprompt:\n");
  });

  it("Frontmatter enthält width/height zwischen model und created", () => {
    const note = buildImageNote(
      {
        initImage: null, initCrop: null,
        denoising: null,
        prompt: "a",
        seed: 1,
        steps: 2,
        model: "flux2-klein-4b",
        width: 1024,
        height: 576,
        date: "2026-07-18T10:00:00",
        negativePrompt: "",
        cfg: 7,
      },
      "img.png",
    );
    expect(note).toMatch(/model: flux2-klein-4b\nwidth: 1024\nheight: 576\ncreated:/);
  });
});

describe("buildImageNote — img2img", () => {
  it("schreibt denoising und init_image bei einem Lauf mit Vorlage", () => {
    const md = buildImageNote(params({ denoising: 0.4, initImage: "Bilder/a.png" }), "Bilder/neu.png");
    expect(md).toContain("denoising: 0.4");
    expect(md).toContain('init_image: "[[Bilder/a.png]]"');
  });

  it("laesst beide Felder weg, wenn es kein img2img war", () => {
    const md = buildImageNote(params(), "Bilder/neu.png");
    expect(md).not.toContain("denoising");
    expect(md).not.toContain("init_image");
  });

  // Ein Fremdplugin schickt Bytes ohne Vault-Datei. Dann ist der Lauf trotzdem img2img —
  // nur die Herkunft ist nicht benennbar. Die Notiz behauptet dann keine.
  it("schreibt denoising ohne init_image, wenn die Vorlage keinen Pfad hat", () => {
    const md = buildImageNote(params({ denoising: 0.4, initImage: null, initCrop: null }), "Bilder/neu.png");
    expect(md).toContain("denoising: 0.4");
    expect(md).not.toContain("init_image");
  });
});

describe("buildImageNote — Pfade, die ein Wikilink nicht tragen kann", () => {
  // Obsidian lässt `#`, `^`, `[`, `]` und `|` in Dateinamen zu; ein Link `[[Art/a #1.png]]` zeigt aber auf `Art/a`. `wikilinkOf` gibt dort `null`.
  it("schreibt das Bild als Klartext und Markdown-Embed, wenn der Pfad ein Linkzeichen trägt", () => {
    const md = buildImageNote(params(), "Art #1/lig-a.png");
    expect(md).toContain('image: "Art #1/lig-a.png"');
    expect(md).toContain("![](<Art #1/lig-a.png>)");
    expect(md).not.toContain("[[");
  });

  it("schreibt init_image als Klartext, wenn der Pfad der Vorlage ein Linkzeichen trägt", () => {
    const md = buildImageNote(params({ denoising: 0.4, initImage: "Bilder/a^b.png" }), "Bilder/neu.png");
    expect(md).toContain("init_image: Bilder/a^b.png");
    expect(md).not.toContain("[[Bilder/a^b.png]]");
  });

  it("lässt einen gewöhnlichen Pfad wie bisher als Wikilink stehen", () => {
    const md = buildImageNote(params({ denoising: 0.4, initImage: "Bilder/a b.png" }), "Bilder/neu.png");
    expect(md).toContain('init_image: "[[Bilder/a b.png]]"');
    expect(md).toContain("![[Bilder/neu.png]]");
  });
});

describe("buildImageNote — ComfyUI-Aufgaben", () => {
  const p = (over: Partial<GenParams>): GenParams => ({
    prompt: "make it rain", negativePrompt: "", seed: 5, steps: 12, cfg: null, model: "unknown",
    width: 1328, height: 768, date: "2026-11-22T01:00:00", initImage: "Bilder/turm.png", initCrop: null, denoising: null, ...over,
  });

  it("Bearbeiten: task, workflow, Quelle, Anweisung, Seed, Steps — kein cfg, kein denoising, kein negative_prompt", () => {
    const fm = buildImageNote(p({ task: "edit", workflow: "flux3-klein-edit.api.json" }), "Bilder/x.png").split("---")[1]!;
    expect(fm).toMatch(/^task: edit$/m);
    expect(fm).toMatch(/^workflow: flux3-klein-edit\.api\.json$/m);
    expect(fm).toMatch(/^init_image: "\[\[Bilder\/turm\.png\]\]"$/m);
    expect(fm).toMatch(/^prompt: make it rain$/m);
    expect(fm).toMatch(/^seed: 5$/m);
    expect(fm).toMatch(/^width: 1328$/m);
    expect(fm).not.toMatch(/^cfg:|^denoising:|^negative_prompt:/m);
  });

  it("Hochskalieren: nur task, workflow, Quelle, Maße, created, image", () => {
    const fm = buildImageNote(p({ task: "upscale", workflow: "upscale-4x-ultrasharp.api.json", width: 5312, height: 3072 }), "Bilder/x.png").split("---")[1]!;
    const keys = [...fm.matchAll(/^([a-z_]+):/gm)].map((m) => m[1]);
    expect(keys).toEqual(["task", "workflow", "init_image", "width", "height", "created", "image"]);
  });

  it("Erzeugen im comfy-Modus nennt den Workflow, aber keine Aufgabe", () => {
    const fm = buildImageNote(p({ workflow: "flux3-klein.api.json", initImage: null }), "Bilder/x.png").split("---")[1]!;
    expect(fm).toMatch(/^workflow: flux3-klein\.api\.json$/m);
    expect(fm).not.toMatch(/^task:/m);
  });
  // Datenfix aus obsidian-kit 0.108.0: Text in Zeitform steht gequotet, sonst liest ein YAML-1.1-Leser eine Zahl.
  // Wirkstelle: `prompt`, `negative_prompt` und `model` sind Nutzertext und gehen über `serializeFrontmatter`.
  it.each(["14:55", "1:30:00"])("ein Prompt %s steht gequotet im Frontmatter", (wert) => {
    const fm = buildImageNote(p({ prompt: wert, negativePrompt: wert }), "Bilder/x.png").split("---")[1]!;
    expect(fm).toMatch(new RegExp(`^prompt: "${wert}"$`, "m"));
    expect(fm).toMatch(new RegExp(`^negative_prompt: "${wert}"$`, "m"));
  });

  it("Gegenprobe: ein Prompt, der keine Zeitform ist, bleibt ungequotet", () => {
    const fm = buildImageNote(p({ prompt: "an apple at 12:30pm" }), "Bilder/x.png").split("---")[1]!;
    expect(fm).toMatch(/^prompt: an apple at 12:30pm$/m);
  });
});
