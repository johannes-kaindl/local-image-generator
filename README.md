# Local Image Generator

Generate images inside Obsidian — on your own machine with the built-in engine or your own server, or through Apple's Image Playground. Four ways to do it, chosen in the settings:

- **Built-in (default):** a model runs **on your GPU inside Obsidian** via WebGPU — pick one in the settings. **SD-Turbo** (≈ 2.6 GB, 512×512) is the default; **SDXL-Turbo** (≈ 7.1 GB, up to 1024×1024, sharper output) is an optional second model you switch to yourself. Nothing to install: click **Download model**, verified by checksum and stored outside your vault, then type a prompt and press Generate.
- **Server:** a local image server you run yourself — [Draw Things](https://drawthings.ai/), [AUTOMATIC1111](https://github.com/AUTOMATIC1111/stable-diffusion-webui), [Forge](https://github.com/lllyasviel/stable-diffusion-webui-forge), or [SD.Next](https://github.com/vladmandic/sdnext) over their shared A1111-compatible HTTP API — with whatever models it has loaded, and the full set of controls (negative prompt, guidance, sizes).
- **ComfyUI:** point it at your own running ComfyUI server and a vault folder of workflows you exported in the API format. The plugin recognizes from each graph which of seven tasks it serves (*Generate · Edit · Variation · Sketch · Inpaint · References · Upscale*, see [ComfyUI tasks](#comfyui-tasks)), and the panel switches between the tasks and between your workflows without opening the settings. Before every run it fills prompt, seed and steps into the workflow, plus size, change strength and negative prompt where the task has them, and leaves everything else (sampler, scheduler, CFG, LoRAs, upscalers) exactly as you built it. A task that starts from an image uploads it, and the note records the size the result actually got. The status line shows a percentage when your ComfyUI accepts a WebSocket connection from Obsidian (ComfyUI 0.37 started with `--enable-cors-header app://obsidian.md` does); otherwise it counts seconds. There is no CFG slider in this mode.
- **Image Playground (mobile):** the mode for your phone — the other three are made for desktop Obsidian (a GPU or a reachable server) and are not tested on a phone. It runs through Apple's Image Playground via a Shortcut you install once (see [Setting up Image Playground](#setting-up-image-playground-mobile) below). Apple decides where the picture is computed, not this plugin: newer systems run Image Playground in Apple's Private Cloud Compute, so your prompt can leave your device. The generated file is saved into your attachment folder like any other backend. The styles are the ones Apple's Image Playground offers, and there is no negative prompt, no size control, no CFG, no starting image. Requires iOS/macOS 26+ and Apple Intelligence.

With the built-in engine, prompts and images stay on your machine. In Server and ComfyUI mode they go to the server you chose: the address you enter, or an image endpoint of the LLM Endpoint Manager if that plugin is installed. If that is another computer, they are sent there. With Image Playground they are handed to Apple.

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](https://github.com/johannes-kaindl/local-image-generator/blob/main/LICENSE) [![Docs: CC BY-SA 4.0](https://img.shields.io/badge/docs-CC%20BY--SA%204.0-lightgrey.svg)](https://github.com/johannes-kaindl/local-image-generator/blob/main/LICENSE-DOCS) [![Release](https://img.shields.io/github/v/release/johannes-kaindl/local-image-generator?label=release)](https://github.com/johannes-kaindl/local-image-generator/releases) [![Obsidian](https://img.shields.io/badge/obsidian-1.16.2%2B-purple)](https://obsidian.md)

> 🇬🇧 English · [🇩🇪 Deutsch](https://github.com/johannes-kaindl/local-image-generator/blob/main/README.de.md)

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/hero-clip.webp" alt="The generator panel with the prompt a lighthouse at dawn: a click on the Watercolor chip appends its words to the prompt, a click on Generate starts the built-in engine, and the lighthouse appears as a watercolor painting" width="800">
</p>

Pick a style, press Generate: the built-in model (SD-Turbo) draws the picture inside Obsidian. Two recordings took 2.1 s and 5.1 s from click to picture on an Apple M5 Pro with the model already loaded; the clip shows the 2.1 s run at its real speed.

## Features

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/generate-panel.png" alt="The generator panel in Obsidian's right sidebar with the built-in engine ready: a prompt field, the style chips, and controls for steps and seed. Negative prompt, guidance and size are absent because SD-Turbo does not support them." width="456">
</p>

- Open the generator from the ribbon icon or the **Open sidebar** command.
- Type a prompt, optionally a **negative prompt** (what to avoid), pick a **size** from 10 curated aspect ratios (square, portrait, landscape, up to 2048), and adjust **steps** (1–50), **CFG** (guidance scale, 1–15) and **seed** to taste. Click a style chip (Sumi-e, Watercolor, Photo, Oil — edit or add your own in settings) to append its look to the prompt; click again to remove it. In ComfyUI mode the negative prompt is locked, with the reason below it, when the workflow has no text node of its own for it.
- **Generate** uses the seed from the field (it never rerolls) and greys itself out once the current prompt/negative prompt/seed/steps/size/CFG exactly match your last result — regenerating without changing anything would just reproduce the same image. **Reroll** rolls a fresh seed and generates a new variation regardless; use the dice icon to reroll the seed by hand without generating.
- **Start from an existing image** (img2img, built-in and server engines): pick a reference image from your vault — or hit **Save & use as reference** on a result you just made, or click **Sketch…** and draw one (in DrawPad if it is installed, otherwise in a built-in canvas; the drawing is saved as a PNG attachment) — and set how far the model may move away from it. The **Change strength** slider is a continuous 0–1 range in both modes and only appears once a reference is actually set. Without a choice, built-in mode center-crops the reference to the model's square input size (a 16:9 image gets cropped, not squished) and server mode scales the image to the chosen size and crops what does not fit, centred, before sending it. **Crop…** opens the picture with a square frame: drag it to the part you want, drag its corner to resize. Both modes then work on that part only (at a size that is not square, server mode also cuts it to that shape), and the result note records it as `init_crop`. More steps also give the slider more room: the entry point is interpolated, but the *meaning* of a given denoising value shifts with the step count — a recipe saved at 4 steps will not look the same at 8. One honest caveat for the built-in **SD-Turbo** at low step counts: turning the slider up does not always move you further from the reference. Measured at 4 steps, 0.625 came out *further* from the original than 0.75. That is a property of the model, not a bug in the slider — SD-Turbo is distilled onto exactly four noise levels, and 0.625 is the one value of the three that lands between two of them, where the model is slightly out of its comfort zone. The effect shrinks as you raise the step count, and SDXL-Turbo does not show it. If a value looks wrong, try its neighbours rather than pushing further in the same direction.
- Switch to the **History** tab to see your past generations as full recipes (prompt · negative prompt · seed · steps · size · CFG · time) — group them by prompt, click one to load its recipe back into Generate, delete single entries, or clear all.
- **Create** saves the image as a new attachment. By default that's all it does (it also opens the image) — set the **Create button** dropdown in settings to **Image + note** to have it also create a note with the generation's prompt, seed, steps, size and date in its frontmatter and the image embedded, and open that note instead. **Insert** always just saves the image and embeds it at your cursor in the note you have open, also while the sidebar has the focus. Selected text stays, and the image goes after it. If the cursor is in the note's properties or in a code block, the image goes after them. In a code block that is never closed or sits inside a quote, callout or list, the plugin only saves the image and tells you why it did not embed it. If you switch to another note, close the note or turn on the reading view while the image is being saved, no link is inserted; the image is saved, and a message names the file and the reason. In reading mode the button is locked.
- **Built-in engine:** both catalog models are distilled — 1–8 steps, no guidance — so in this mode the panel shows only what a model honours: prompt, steps (1–8), seed and the style chips, plus a size picker once you have more than one size to choose from (SD-Turbo is fixed at 512×512; SDXL-Turbo also offers 1024×1024). Negative prompt and CFG stay server-only either way — no built-in model supports guidance.
- **Server:** which model actually runs is chosen in your server app (Draw Things, AUTOMATIC1111, etc.), not in this plugin — the plugin sends generic generation parameters and shows the server's active model name as a status hint.

The interface is available in English and German, switching automatically to match Obsidian's own language setting — no separate language option to set.

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/style-chips.png" alt="The style chips under the prompt field: Sumi-e, Watercolor, Photo and Oil." width="380">
</p>

### ComfyUI tasks

In ComfyUI mode the panel shows a switch with seven tasks. A task runs as soon as your workflow folder holds a workflow of the matching shape:

| Task | What it does | Workflow it needs |
|---|---|---|
| **Generate** | Makes an image from a prompt. | A sampler fed by an empty latent |
| **Edit** | Changes an image by instruction, for example with FLUX.3 klein edit. | One `LoadImage` that reaches the sampler's latent without `VAEEncode` |
| **Variation** | Redraws an image. **Change strength** sets how far the result may move away from it and starts at the value of the workflow; the result has the size of the image. | `LoadImage` through `VAEEncode` into the sampler, with a denoise below 1 and no mask |
| **Sketch** | Makes a new image that follows the outlines of an image or drawing, in the size you pick. | One ControlNet apply node with a Canny edge map of the image, and an empty latent |
| **Inpaint** | Redraws only the region you paint over. | One `LoadImage` and one `LoadImageMask` that reads the red, green or blue channel |
| **References** | Makes one image from several reference images. | Several `LoadImage` nodes that all lead to the sampler, and one prompt node for its positive input. Qwen image edit workflows belong here too, even with a single image |
| **Upscale** | Enlarges an image, for example with 4x-UltraSharp. | `LoadImage` and an upscale model, no sampler |

- **Right-click an image** (in the file list, on its tab, or embedded in a note in the editor) to start from it: *Edit image with ComfyUI*, *Create a variation with ComfyUI*, *Use as sketch in ComfyUI*, *Repaint a region with ComfyUI*, *Use as first reference in ComfyUI* and *Upscale image with ComfyUI*. The menu shows only the tasks your workflow folder has a usable workflow for. The panel opens on that task with the image in place; nothing runs until you click.
- **Mask:** **Paint mask…** lets you paint over the region that should be redrawn, in DrawPad if it is installed, otherwise in a built-in canvas. The mask is saved neither in your vault nor in the history, so paint it again after loading a recipe. Choosing another image or crop drops it. The longest edge may be at most 2048 px; the same limit applies to Variation and Upscale. Choose a crop or a smaller image otherwise.
- **References:** the first image goes into the **Reference** row, the others into **Reference 2**, **Reference 3** and so on. The workflow decides how many there are, and the run stays locked until every row has an image. A result note lists them under `references`.
- **Memory:** the panel shows how much memory the server has free, for example *ComfyUI memory: 38.2 GB free of 68.7 GB*. **Unload models after each run** in the settings asks ComfyUI to free its memory when a run ends. It is off by default, because the next run then has to load the models again, for everyone who uses this server.
- **What has been tested:** the code behind Generate, Edit and Upscale has run against a real ComfyUI (0.43). Variation, Sketch, Inpaint, References, the memory line and unloading have so far run only against a simulated ComfyUI server.

Masks and additional reference images need ComfyUI mode; the Server mode cannot take them.

## For plugin developers

This plugin exposes image generation to other Obsidian plugins. Read it defensively — it may be missing or disabled:

```ts
const api = (app as any).plugins?.plugins?.["local-image-generator"]?.api;
if (api?.apiVersion === 1) {
  const s = api.status();               // synchronous, no network
  if (s.ready) {
    const r = await api.generate({ prompt: "a quiet lake at dawn" });
    if (r.ok) {
      // r.image.base64 — PNG, no data: prefix
      // r.image.params — what was ACTUALLY computed, not what you asked for
      await api.save(r.image);          // optional: writes to the user's output folder
    }
  }
}
```

`status().presets` lists the user's style presets (`{ id, label, suffix }`), so you can offer them next to your own choices instead of keeping a second list. The list belongs to the user and can change between two calls — read it when you need it and keep at most the `id`; a stored `id` may have been deleted since. It is a copy; changing it does not touch the plugin's settings. Older versions of the plugin do not carry the field.

`status().capabilities` tells you what the active backend can honour. The built-in engine is guidance-free and fixed at 512×512, so a CFG or size control in your UI would be a prop. `capabilities.initImage` is `true` for the built-in engine and for a server; in ComfyUI mode it is `true` only when the workflow folder holds a usable variation workflow, and `generate()` then runs that one. `capabilities.negativePrompt` is `false` in ComfyUI mode when the generate workflow has no text node of its own for it. Ask the fields rather than the mode.

`r.image.params.cfg` can be `null`: it means the plugin did not determine the value, which happens in ComfyUI mode, where the user's workflow carries its own CFG. If you write the params into a note, leave the field out in that case instead of substituting a number.

To generate from a reference image, pass it as base64 (no `data:` prefix) plus an optional `denoising` between 0 and 1 (default `0.75`, in ComfyUI mode the value of the variation workflow; higher means further from the original):

```ts
if (api.status().capabilities.initImage) {
  const r = await api.generate({ prompt: "the same lake, at dusk", initImage: pngBase64, denoising: 0.4 });
  // r.image.params.denoising tells you what was actually applied — null means it was
  // ignored (no reference image was sent).
}
```

The built-in engine only re-runs part of its fixed step schedule, but it interpolates the entry point rather than snapping to it, so `denoising` is continuous there too — same as the server backend. Either way, `r.image.params.denoising` is the value that governs; treat it as the source of truth, not the number you passed in. In ComfyUI mode `r.image.params.task` is `"img2img"` for such a run, and `width` and `height` are measured on the result. More steps also give it more room to matter: the same `denoising` value looks different at 4 steps than at 8.

**Editing and upscaling (ComfyUI mode).** `capabilities.edit` and `capabilities.upscale` say whether the workflow folder holds an edit or an upscale workflow; both are `false` outside ComfyUI mode. Both use the workflow the user picked in the panel. Sketch, Inpaint and References cannot be started through the API.

```ts
const caps = api.status().capabilities;
if (caps.edit) {
  const r = await api.generate({ task: "edit", prompt: "turn it into a rainy evening, keep the shop unchanged", initImage: pngBase64 });
  // r.image.params.task === "edit"; width and height are measured from the result (the edit workflow resizes to
  // about one megapixel), negativePrompt is "", cfg and denoising are null.
}
if (caps.upscale) {
  const r = await api.upscale({ image: pngBase64 });
  // r.image.params is { task: "upscale", workflow, width, height, created } — an upscale has no prompt, seed or steps.
  if (r.ok) await api.save(r.image);
}
```

Both fields and `upscale()` are additive (`apiVersion` stays 1); older installs don't carry them, so check `typeof api.upscale === "function"`.

The API never starts a download. If the model is missing you get `{ ok: false, reason: "model-not-downloaded" }` — the user has to click that button themselves.

**`status()` can be stale — use `recheck()` when it matters.** `status()` is synchronous and makes no network call: in Server and ComfyUI mode it reports the *last known* reachability, checked on load, after a failed run, when the engine or the address changes, when the LLM Endpoint Manager is switched on or off or changes one of its endpoints, or when the user clicks **Test connection** or **Retry**. If the server was down and has since come back up, `status().ready` stays `false` — and `generate()` keeps refusing — until someone re-checks.

`recheck()` is that re-check: one network call, then the fresh status.

```ts
let s = api.status();                   // free, may be stale
if (!s.ready && s.reason === "unreachable") {
  s = await api.recheck();              // one network call, now current
}
if (s.ready) { /* … */ }
```

Call it when a stale `unreachable` would block you — not before every generation. In built-in mode it is deliberately a no-op that returns the current status: there is no remote state that could have changed behind the plugin's back, and a "re-check" that checks nothing would be a prop. `recheck()` was added in 0.10.0; it is additive, so `apiVersion` stays `1` — guard for it with `typeof api.recheck === "function"` if you support older installs.

`generate()`'s failure `reason`:

| `reason` | when |
| --- | --- |
| `busy` | a generation is already running (yours, another plugin's, or the panel's) |
| `not-configured` | Server or ComfyUI mode with nothing set up: no address and no image endpoint, or ComfyUI mode without a usable generate workflow |
| `unreachable` | Server or ComfyUI mode, endpoint set but not responding, or the LLM Endpoint Manager cannot offer it right now (switched off, key missing, manager not active, none usable) — see the staleness note above |
| `model-not-downloaded` | built-in mode, the model isn't downloaded — this plugin never downloads on its own |
| `no-gpu` | built-in mode, the GPU doesn't meet the built-in engine's requirements |
| `failed` | the backend threw while generating; `message` carries its raw, untranslated text |
| `unsupported` | `task: "edit"` (or `upscale()`) outside ComfyUI mode, without a matching workflow in the workflow folder, or without an image |

`save(image, opts?)` resolves to `{ ok: true, imagePath, notePath }` — `notePath` is `null` when no note was requested (`opts.createNote === false`, or it falls back to the user's own setting) or when the note write itself failed after the image was already saved (the image save still counts as success) — or to `{ ok: false, reason: "write-failed", message }` if writing the *image* failed (disk error, or the plugin was disabled between your `generate()` and `save()` calls).

`onProgress?(pct, phase)` on the request lets you show a load phase instead of a hang: `phase` is `"loading-model"` or `"generating"`; `pct` is `0`–`100`, or `null` when the backend reports no progress (Draw Things has no progress endpoint) — show an indeterminate spinner in that case.


### Cancelling a run

Pass an `AbortSignal` and the run comes back as `{ ok: false, reason: "aborted" }`:

```js
const ctl = new AbortController();
const r = await api.generate({ prompt: "a lake at dusk", signal: ctl.signal });
```

**What cancelling actually does depends on the mode.** Built-in: a real stop — the diffusion loop quits between two steps and the decoder never runs. Server and ComfyUI: only the waiting ends; the server finishes the image, you just stop looking at it. Obsidian's `requestUrl` knows neither abort nor timeout, so an HTTP call already in flight cannot be taken back.

For a batch this is still the useful half: the image in progress finishes remotely, the next one never starts. Passing no signal changes nothing — `apiVersion` stays 1.

## Installation

There are two ways to get the plugin.

**Recommended — via [AnySource Sideloader](https://github.com/johannes-kaindl/anysource-sideloader)**, which installs and updates plugins from any git forge. Subscribe to this catalog once:

```
https://git.jkaindl.de/jkaindl/obsidian-catalog/raw/branch/main/catalog.json
```

Local Image Generator then appears in the sideloader's plugin list and updates like any other plugin — no manual copying, and every download is checksum-verified. To install just this one plugin without the catalog, add its repository URL as a source instead: `https://github.com/johannes-kaindl/local-image-generator`.

**By hand**, if you would rather not add another plugin:

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/johannes-kaindl/local-image-generator/releases).
2. Copy them into `<vault>/.obsidian/plugins/local-image-generator/`.
3. Obsidian → Settings → Community plugins → enable **Local Image Generator**.

Updates then have to be repeated by hand — the sideloader route exists to avoid exactly that.

Once installed:

1. **Built-in engine (default):** open the generator and click **Download model** — or do it from **Settings → Local Image Generator → Engine**. The button names the size of the currently selected model (SD-Turbo, ≈ 2.6 GB, by default); pick SDXL-Turbo there first if you want the sharper, larger model instead. When the status says *Ready*, generate. That's the whole setup.
2. **Server instead?** Switch **Engine** to *Server (Draw Things / A1111)*, enter the server's URL in **Server endpoint**, and click **Test connection**. For ComfyUI see [Setting up ComfyUI](#setting-up-comfyui-optional).

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/first-run.png" alt="The generator panel right after installing: prompt field, style chips and controls, and below them the notice that the built-in model is not downloaded yet, with a Download model (2.5 GB) button." width="380">
</p>

### Setting up a server (optional)

Pick one — this plugin talks to any of them the same way:

**Draw Things** (macOS, easiest to get started with — no command line):
1. Install Draw Things from the Mac App Store.
2. In Draw Things' own settings, enable its **API Server**. The default address is `http://127.0.0.1:7860`.
3. Use that address as this plugin's **Server endpoint**.

**AUTOMATIC1111** (`stable-diffusion-webui`): Launch it with the `--api` flag (e.g. add `--api` to `COMMANDLINE_ARGS`). It serves the same API at `http://127.0.0.1:7860` by default.

**Forge** (`stable-diffusion-webui-forge`): Same A1111-compatible API — launch with `--api`, same default address.

**SD.Next**: Same A1111-compatible API family — check its docs for the equivalent launch flag if the API isn't enabled by default.

In all four cases, once the server is running with its API reachable, enter its URL in this plugin's settings and click **Test connection**. The status line and settings both show the server's active model name once connected.

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/settings-server.png" alt="The Engine section of the settings switched to Server: the engine picker showing Draw Things / A1111 and the server endpoint field with a Test connection button." width="380">
</p>

### Setting up ComfyUI (optional)

1. Start ComfyUI. By default it listens on `http://127.0.0.1:8188`, the ComfyUI desktop app on `http://127.0.0.1:8000`.
2. In ComfyUI, export each workflow you want to use in the API format (**Save (API format)**, not the normal save) and put the `.json` files into one folder of your vault.
3. In this plugin's settings, switch **Engine** to *ComfyUI (your workflow)*, enter the address in **ComfyUI endpoint**, pick the folder in **Workflow folder** and click **Test connection**. The settings list every file with its task, or with the reason it cannot be used.

### Setting up Image Playground (mobile)

Requires **iOS/macOS 26+ and Apple Intelligence**. The plugin talks to Image Playground through a Shortcut you install once — there is no other way for a third-party app to reach it on iOS.

1. Get the Shortcut named **`Generate Image (Obsidian)`** — either import Johannes Kaindl's shared version (link and setup walkthrough: [jkaindl.de/uplink/apple-shortcuts](https://jkaindl.de/uplink/apple-shortcuts/)) or build your own: a Shortcut that takes the passed-in text as the prompt, runs an **Image Playground** action with it, and saves the result into your vault with a **Save File** action.
2. Switch **Engine** to *Image Playground (Apple shortcut, mobile)* in this plugin's settings.
3. Enter the exact Shortcut name in **Shortcut name** — it defaults to `Generate Image (Obsidian)`, matching the shared Shortcut above; if you renamed yours, this field has to match exactly.
4. Generate as usual. Running it briefly switches you to the Shortcuts app and back — that hand-off is normal (enabling *Reduce Motion* in iOS Accessibility settings makes it noticeably shorter).

The central guide — the Shortcut's import questions, the full error table (guardrail refusals, a missing Shortcut, timeouts), and requirements in detail — lives at [jkaindl.de/uplink/apple-shortcuts](https://jkaindl.de/uplink/apple-shortcuts/).

## Usage

1. Built-in engine: make sure the model is downloaded (the panel offers the button if it isn't). Server mode: make sure your image server (Draw Things, AUTOMATIC1111, Forge, or SD.Next) is running and its API is reachable — the panel tells you if it isn't.
2. Open the generator (ribbon icon or the **Open sidebar** command).
3. Type a prompt, adjust steps / seed (and, in server mode, negative prompt / size / CFG), and press **Generate**. The first image after an Obsidian start takes a few seconds longer with the built-in engine — the model is being loaded into the GPU; the status line counts along.
4. Use **Create** to save the image as a new attachment and open it, or **Insert** to save it and embed it at your cursor. Set the **Create button** dropdown to **Image + note** in settings first if you also want a note with the generation's details in its frontmatter.
5. Revisit past generations any time from the **History** tab.

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/history.png" alt="The History tab listing two runs, each with its prompt, seed, step count and time, sorted by recency, with toggles for Recent and By prompt and a Clear all button." width="456">
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/result-note.png" alt="A result note: the recipe in its frontmatter — prompt, seed, steps, cfg, model, size and the image filename — followed by the embedded picture." width="496">
</p>

## Command line

The plugin adds commands to Obsidian's command line interface (it has to be switched on in Obsidian's general settings). They run as `obsidian <command>`, work against the running desktop app and answer in English. No command generates an image, downloads or loads a model, or writes to the vault. All of them only read, except `history-clear`, which empties the history the plugin keeps. Add `format=json` for scripts, and read `ok` in that answer to see whether the call succeeded.

A plugin command in a vault that is not the default vault is only reached with `vault=<name>` as the **first** argument; without it the CLI answers `Error: Command … not found`. The exit code of the CLI is 0 even for errors; `obsidian-shell run` turns them into exit code 20.

| Command | Parameters | What it does |
|---|---|---|
| `local-image-generator:status` | | Lists the commands and the state: engine, readiness, server or model state, output settings, number of history entries; in ComfyUI mode also the workflow of each task and whether models are unloaded after a run |
| `local-image-generator:history` | `limit=<n>` (1 to 20, default 10) | The recipes of the **History** tab, newest first, with their prompts and the vault path of a template image |
| `local-image-generator:workflows` | | Reads the ComfyUI workflow folder of the settings and names each file's role (`txt2img` for Generate, `edit`, `img2img` for Variation, `controlnet-canny` for Sketch, `inpaint`, `references`, `upscale`), or why it cannot be used |
| `local-image-generator:check-server` | | Asks the configured image server or ComfyUI server whether it answers, as **Test connection** does |
| `local-image-generator:history-clear` | `delete` (required), `dry-run` | Deletes every entry of the **History** tab, as **Clear all** does; images and notes in the vault stay. It cannot be undone. `dry-run` only says how many entries it would delete |

`check-server` waits at most 3 seconds for the server's answer; after that the call still succeeds, with `"reachable":false`. With the LLM Endpoint Manager installed and *automatic (first reachable)* selected, its image endpoints are first asked one after another; the whole call takes at most 240 seconds and then ends with the error `failed`. If none of the enabled image endpoints can be used, the answer is `"reachable":false` and says so; a manager without an image endpoint, or with all of them switched off, is `refused` with that reason. If you picked a particular endpoint that cannot be used, also because the manager is off, the answer is `"reachable":false` and says that nothing would be sent and why; `reason` holds the short code of the manager if it gave one. These limits come from the code and its tests; the duration against a real server has not been measured.

`status` shows no server address and no prompt. `workflows` is refused while no workflow folder is set. `check-server` is refused in the built-in and Image Playground engines and while neither an address is set nor an endpoint picked; a server that does not answer is a successful call with `"reachable":false`.

```text
$ obsidian local-image-generator:history limit=2
2 of 3 history entries, newest first.
1. 2026-01-03T10:00:00 seed 3, 512x512, invented: a lighthouse at dusk
2. 2026-01-02T10:00:00 seed 2, 512x512, invented: a paper boat

$ obsidian local-image-generator:workflows
3 workflow files in Flows, 2 usable.
bigger.api.json: upscale (in use)
broken.json: not usable (json)
paint.api.json: txt2img (in use)

$ obsidian local-image-generator:check-server format=json
{"contract":1,"ok":true,"command":"local-image-generator:check-server","effect":"none","paths":[],"data":{"engine":"comfy","reachable":true,"model":null}}
```

## Requirements

- **On mobile, only Image Playground is supported.** Built-in, Server and ComfyUI all need a desktop Obsidian install — a GPU or a reachable local server. Image Playground needs **iOS/macOS 26+ and Apple Intelligence**; on a device or OS version without it, that mode simply is not usable — pick one of the other three on desktop instead.
- **Built-in engine:** a GPU that Obsidian's WebGPU can use with 16-bit shaders (`shader-f16`) — Apple Silicon Macs qualify, as do most current discrete GPUs. Disk and peak GPU memory depend on which model you pick: **SD-Turbo** needs ≈ 2.6 GB of disk and roughly 4 GB of free memory while an image is being made; **SDXL-Turbo** needs ≈ 7.1 GB of disk, and briefly needs about *double* that while its session is built for the first time (the weights sit in the JS heap **and** on the GPU until loading finishes) — roughly 13 GB peak. On Apple Silicon, where CPU and GPU share one pool, those 13 GB come out of the same memory; on a discrete GPU the JS half sits in host RAM instead. That can get tight on a 16 GB machine. The panel tells you if the GPU does not qualify at all; the server mode is the way out then.
- **Server mode:** any A1111-compatible local image server, running and reachable — Draw Things, AUTOMATIC1111, Forge, or SD.Next. The server app owns the model, its hardware requirements and its own disk footprint.
- **ComfyUI mode:** your own ComfyUI server, running and reachable, with the models and custom nodes your workflows use, and at least one workflow exported in the API format.
- **No API keys:** in Server and ComfyUI mode the plugin sends no API key, not even one stored in the LLM Endpoint Manager. A server that requires a key cannot be used.

## Configuration

<p align="center">
  <img src="https://raw.githubusercontent.com/johannes-kaindl/local-image-generator/main/docs/images/settings.png" alt="The plugin settings with the built-in engine selected: the engine picker, the SD-Turbo model row showing Not downloaded with a Download button, the Create button mode, default steps, the editable list of style chips, image and note folders, and the download source under Advanced." width="515">
</p>

**Settings → Local Image Generator**:

- **Engine** — *Built-in (on your GPU)*, *Server (Draw Things / A1111)*, *ComfyUI (your workflow)* or *Image Playground (Apple shortcut, mobile)*.
  - Built-in shows a **model** dropdown (SD-Turbo / SDXL-Turbo) and, below it, that model's **row**: size, license, status, and **Download** / **Cancel** / **Remove**. Switching to a model other than SD-Turbo asks for confirmation before it downloads anything. Nothing is downloaded until you click Download. **Show model picker in the panel** offers the choice in the generator too, once both models are downloaded.
- **Connection** (not with the built-in engine)
  - Server shows the **Server endpoint** — the URL of your local image server (e.g. `http://127.0.0.1:7860`), plus a **Test connection** button that checks reachability and reports the server's active model.
  - ComfyUI shows the **ComfyUI endpoint** in the same way. Both modes share this one field, so check the address after you switch.
  - With the [LLM Endpoint Manager](https://github.com/johannes-kaindl/llm-endpoint-manager) installed, an **Endpoint** dropdown takes the place of the address, with one choice for Server and one for ComfyUI. *automatic (first reachable)* takes the first image endpoint that answers. If you pick a particular endpoint, no other one steps in: when it is switched off, deleted or missing its key, nothing is sent and the message says why. While the manager is off, *automatic* uses the address you entered in this plugin. A particular endpoint you picked stays picked: nothing is sent until you switch the manager on again or click **Remove choice** in the settings.
  - Image Playground shows the **Shortcut name**.
- **Storage** — the **Image folder** (leave empty to use Obsidian's attachment folder, with autocomplete for existing folders) and the **Note folder** used when Create makes a note (leave empty to put the note next to the image). In ComfyUI mode also the **Workflow folder** with its list of files, and **Unload models after each run** (off by default).
- **Output** — the **Create button** dropdown (Image only or Image + note) and **Default steps**, the starting value of the steps slider (1–50).
- **Styles** — the same style presets shown as chips under the prompt field. Edit a preset's label or prompt text, delete it, or add a new one.
- **Advanced → Download source** — the base URL the model files are fetched from. The default is this plugin's model repository on Hugging Face; point it at a mirror or a local server if you need to. Files already downloaded stay valid whatever the URL says. Only https addresses and local http addresses (127.0.0.1, localhost, [::1]) are accepted; anything else is refused with a notice and the previous value stays.
- **Delete old SD-Turbo weights** (only shown if detected) — if you're upgrading from a pre-0.5 version of this plugin, which cached a different conversion of the model in the browser's Cache API, this row lets you delete those ~2.5 GB in one click. The 0.6 engine uses its own files and never reads the old ones.

## How it works

The plugin owns the interface — prompt, presets, history, where files land — and one of four **backends** owns the generation (Image Playground is described at the top of this page):

**Built-in engine.** The selected catalog model (SD-Turbo, or SDXL-Turbo) runs inside Obsidian through [onnxruntime-web](https://onnxruntime.ai/docs/tutorials/web/) on the WebGPU backend. The model files are this plugin's **own ONNX conversion** of the official `stabilityai/sd-turbo`/`stabilityai/sdxl-turbo` weights (fp16 weights, fp32 inputs/outputs), published in the plugin's model repository together with the license and a notice; the conversion script is in `tools/convert/`. On first use after Obsidian starts (or after switching models), the model's sessions — three for SD-Turbo (text encoder, UNet, VAE decoder), four for SDXL-Turbo (two text encoders, UNet, VAE decoder) — are loaded into the GPU — the status line counts the seconds — then each image takes one text-encoder pass, 1–8 UNet steps and a VAE decode. SDXL-Turbo's UNet alone is ≈ 5 GB and exceeds the single-file limits both ONNX and the browser's JS heap impose, so it is split into external-data buckets at conversion time and reassembled by the engine at load. The pipeline (CLIP tokenizer, Euler-ancestral scheduler, seeded noise) is pure TypeScript and unit-tested against fake sessions.

**Server.** A generation is one `POST /sdapi/v1/txt2img` against the endpoint you configured, carrying nothing but the generic parameters shown in the panel (prompt, negative prompt, size, steps, CFG, seed). With a reference image it is one `POST /sdapi/v1/img2img` instead, which also carries the image and the change strength. While it runs, the panel polls `GET /sdapi/v1/progress` once a second for a percentage — a server that does not offer that endpoint (Draw Things answers 404) simply shows an elapsed-time counter instead, and the plugin stops asking after the first 404. The connection test and the model name in the status line come from `GET /sdapi/v1/options`. All of these calls go through Obsidian's own `requestUrl`, which is not subject to browser CORS rules. It knows neither abort nor timeout, so the plugin sets its own limits: 3 seconds for the connection test, 1 second for a progress query, 30 minutes for a generation. Without them an unreachable server would hang the panel forever rather than report that it is unreachable.

**ComfyUI.** The plugin uploads the images a task needs (`POST /upload/image`), sends the filled-in workflow (`POST /prompt`), asks `GET /history/<id>` once a second whether the job is done and then fetches the image with `GET /view`. The percentage comes from a WebSocket connection (`/ws`), if the server accepts one. `GET /system_stats` serves the connection test and the memory line, and `POST /free` is sent after a run only if **Unload models after each run** is on.

Either way, the image is written into your vault as an ordinary attachment. The recipe behind it (prompt, seed, steps, size, CFG, model, time) goes into the plugin's local data file, which is what the History tab reads — the image file itself carries no dependency on the plugin.

## How network and storage are used

**Out of the box the plugin downloads nothing.** The built-in engine needs model files, and it fetches them **once per model, only when you click Download** (in the generator panel or in the settings) — you pick which of the two catalog models to download; nothing else is fetched automatically. Both come from this plugin's model repository on Hugging Face, which redirects the downloads to its own delivery servers (addresses under `hf.co`):

**SD-Turbo** (default, ≈ 2.6 GB total):

| File | Size | What it is | License |
|---|---|---|---|
| `sd-turbo/text_encoder/model.onnx` | ≈ 681 MB | CLIP text encoder (fp16) | Stability AI Community License |
| `sd-turbo/unet/model.onnx` | ≈ 1.7 GB | UNet (fp16) | Stability AI Community License |
| `sd-turbo/vae_decoder/model.onnx` | ≈ 99 MB | VAE decoder (fp16) | Stability AI Community License |
| `sd-turbo/vae_encoder/model.onnx` | ≈ 68 MB | VAE encoder (fp16) — for img2img | Stability AI Community License |
| `sd-turbo/tokenizer/vocab.json`, `merges.txt` | ≈ 1.6 MB | CLIP BPE tokenizer data | (part of the model release) |

**SDXL-Turbo** (optional second model, ≈ 7.1 GB total):

| File | Size | What it is | License |
|---|---|---|---|
| `sdxl-turbo/text_encoder/model.onnx` | ≈ 246 MB | CLIP-L text encoder (fp16) | Stability AI Community License |
| `sdxl-turbo/text_encoder_2/model.onnx` | ≈ 1.4 GB | OpenCLIP bigG text encoder (fp16) | Stability AI Community License |
| `sdxl-turbo/unet/model.onnx` + 13 external-data buckets | ≈ 5.1 GB | UNet (fp16, split across files — no single file exceeds 2 GB) | Stability AI Community License |
| `sdxl-turbo/vae_decoder/model.onnx` | ≈ 198 MB | VAE decoder (fp32 — see note below) | Stability AI Community License |
| `sdxl-turbo/vae_encoder/model.onnx` | ≈ 137 MB | VAE encoder (fp32 — same fp16 range issue as the decoder, measured) — for img2img | Stability AI Community License |
| `sdxl-turbo/tokenizer{,_2}/vocab.json`, `merges.txt` | ≈ 3.2 MB | CLIP BPE tokenizer data, both encoders | (part of the model release) |

SDXL-Turbo's VAE decoder **and** VAE encoder both stay **fp32** — both measured activations exceed fp16's range under the WebGPU execution provider (the encoder's peak sits around 300k–500k), and for the decoder that produced a silent, error-free pure-black image with no other symptom. Everything else in both models is fp16.

Shared by both models:

| File | Size | What it is | License |
|---|---|---|---|
| `runtime/ort-<version>/ort-wasm-simd-threaded.asyncify.wasm` | ≈ 24 MB | ONNX Runtime Web (the same version the plugin is built against) | MIT |

Every file is checked against a SHA-256 pinned in the plugin before it is used; a mismatch is discarded and reported. Before downloading any model other than the default (currently just SDXL-Turbo) the plugin shows a confirmation dialog naming its size and the peak-memory note above — cancelling it downloads nothing. The files live in the browser's Cache API inside Obsidian's profile — **outside your vault**, so they are never synced — and **Remove** in the settings deletes them again. You can cancel a download at any time; finished files are kept.

**Where are the models stored?** Once per Obsidian profile, not per vault: the models and the ONNX runtime sit in the browser's Cache API inside Obsidian's profile, so every vault you open in that profile shares the same copy (SD-Turbo ≈ 2.6 GB, SDXL-Turbo ≈ 7.1 GB; the runtime is shared by both). They are not in the vault folder, so Obsidian Sync does not carry them to your other devices — each device downloads once. **Remove** in the settings deletes the active model's files again (the confirmation shows their size) and leaves the shared runtime in place. The storage place cannot be moved to a folder of your choice, because the Cache API cannot point at one. In server mode the plugin downloads nothing and uses the models your Draw Things, AUTOMATIC1111, Forge, SD.Next or ComfyUI already has.

These are all the connections the plugin makes. In Server and ComfyUI mode they go to the image server you chose: the address in the settings, or the image endpoints of the LLM Endpoint Manager if that is installed.

| Engine | Request | What it is for | When |
|---|---|---|---|
| Built-in | `GET` from the download source | the files listed above | only after you click **Download** |
| Server | `GET /sdapi/v1/options` | does the server answer, which model is active | server check (see below) |
| Server | `POST /sdapi/v1/txt2img` or, with a reference image, `/sdapi/v1/img2img` | sends prompt, settings and reference image, returns the result | when you generate |
| Server | `GET /sdapi/v1/progress` | percentage | once a second during a run |
| ComfyUI | `GET /system_stats` | does the server answer, how much memory is free | server check (see below) and after every run |
| ComfyUI | WebSocket `/ws` | percentage | during a run |
| ComfyUI | `POST /upload/image` | sends the image you start from, the mask and further reference images | at the start of a run that uses images |
| ComfyUI | `POST /prompt` | sends the workflow with your prompt and settings | at the start of a run |
| ComfyUI | `GET /history/<id>`, then `GET /view` | is the job done, then the finished image | once a second during a run, then once |
| ComfyUI | `POST /free` | asks the server to unload its models | after a run, only with **Unload models after each run** |
| Image Playground | none by the plugin | the prompt goes to the Shortcuts app through a `shortcuts://` link | when you generate |

- **The server check** runs when the plugin loads, after the engine or the address changes (also when the change arrives through sync), when the LLM Endpoint Manager is switched on or off or changes one of its endpoints (during a run: when the run ends), after a failed run and when you click **Test connection** or **Retry**. Another plugin can start it through `recheck()`, and so can the `check-server` command.
- **With the LLM Endpoint Manager** the plugin also looks up the endpoint again before each run. With *automatic (first reachable)* it asks the image endpoints one after another until one answers. Before a run goes to an address that has not been checked, it asks that server for its status (`/sdapi/v1/options` or `/system_stats`), without a prompt or an image, and sends nothing if it is not a server of the chosen mode.
- **ComfyUI keeps the images it gets:** uploads go to its input folder, and the plugin does not delete them there.
- Links in the panel and the settings open in your browser when you click them. No telemetry.

- With the built-in engine, prompts and generated images never leave your machine; for the other modes see the top of this page.
- Generated images are saved as normal attachments inside your vault, exactly like any image you'd add yourself. Generation history (prompts, seeds, settings) is stored in the plugin's own local data file, also on your machine.
- **Upgrading from before 0.5?** Those versions cached a different model conversion (~2.5 GB) in the Cache API. The 0.6 engine does not use it; the plugin shows a one-time notice if it finds it, and **Settings → Delete old SD-Turbo weights** removes it.

## Privacy

- **No telemetry.** The plugin does not collect, transmit, or phone home any usage data, prompts, or images.
- **No network access** other than (a) the model download you start yourself, from the download source shown in the settings, and (b) in Server and ComfyUI mode, the image server you chose, including a check when the plugin loads. [How network and storage are used](#how-network-and-storage-are-used) lists every request. Image Playground goes through Apple's Shortcuts app, see the top of this page.

## Model & licenses

- **Plugin code:** AGPL-3.0-or-later (see [`LICENSE`](https://github.com/johannes-kaindl/local-image-generator/blob/main/LICENSE)).
- **Built-in models:** two catalog entries, both by Stability AI, both redistributed as this plugin's own ONNX conversion (fp16 weights, fp32 inputs/outputs) under the [Stability AI Community License](https://huggingface.co/stabilityai/sd-turbo/blob/main/LICENSE.md) — free for research, non-commercial and limited commercial use; read the license before using generated images commercially. *Powered by Stability AI.* Conversions are reproducible from the official weights with `tools/convert-model.sh <sd-turbo|sdxl-turbo>`; no third-party conversion is involved.
  - [SD-Turbo](https://huggingface.co/stabilityai/sd-turbo) — the default.
  - [SDXL-Turbo](https://huggingface.co/stabilityai/sdxl-turbo) — the optional second model, sharper output at up to 1024×1024, ≈ 7.1 GB.
- **Server and ComfyUI mode:** the model is whatever your server app has loaded — its license applies to the images it makes. Check its model card before using generated images, especially for commercial purposes.

## Roadmap

Separating the interface from the backends keeps both halves replaceable — img2img, the plugin API for other Obsidian plugins, and SDXL-Turbo as a second built-in model were all ideas once listed here and have since shipped. Further built-in catalog entries remain an option as the format proves itself.

## Documentation

- [Documentation index](https://github.com/johannes-kaindl/local-image-generator/blob/main/docs/README.md) — all guides in one place.
- [Getting started](https://github.com/johannes-kaindl/local-image-generator/blob/main/docs/getting-started.md) — from the install to your first image.
- [Troubleshooting](https://github.com/johannes-kaindl/local-image-generator/blob/main/docs/troubleshooting.md) — the exact message, its cause and the fix.

## License

AGPL-3.0-or-later — see [LICENSE](https://github.com/johannes-kaindl/local-image-generator/blob/main/LICENSE). Model licensing is a separate matter — see [Model & licenses](#model--licenses) above.
