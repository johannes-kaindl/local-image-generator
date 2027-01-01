# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (without a `v` prefix).

## [Unreleased]

## [0.32.0] — 2027-01-01

### Changed

- With ComfyUI, the image size starts at the size of the workflow’s empty latent (for example 1024 × 1024 for SDXL) until you choose one. A size outside the list appears as an extra entry. Until now every run started at 512 × 512.

### Fixed

- If the plugin is disabled while a template image is still uploading, no job is sent to the image server afterwards.
- If LLM Endpoint Manager answers in an unexpected form, the plugin reports that there is no usable endpoint instead of failing.

## [0.31.0] — 2026-12-31

### Added

- A reference workflow for “Sketch” (SDXL with ControlNet Canny) in `comfy/workflows/`.

### Changed

- If `data.json` is there but cannot be read (half written, empty, damaged), the plugin does not start instead of running with default settings. The file stays as it is, and a notice offers to start over.

### Fixed

- After “Insert into note”, “Saved” appears only when the link is in the note on disk. If the note could not be saved, or is still being loaded or saved, the message names the image and the note.
- Prompt, model, workflow and image names stay text in the properties of an image note.
- Writing into a note no longer closes a table cell you are typing in, and a note edited in a Canvas card or the page preview is written through that editor. Until now typed text or a result could get lost.
- Rare losses of settings are closed: changes made on a new device that receives a damaged `data.json` are no longer overwritten without a notice.

## [0.30.1] — 2026-12-25

### Fixed

- **Insert** puts the image into the table cell or quote where the cursor is. Before, it landed below the line, outside the table or quote.

## [0.30.0] — 2026-12-25

### Security

- If you picked an endpoint of the LLM Endpoint Manager in the settings, no other one takes its place. If it is switched off, deleted or has no key, or the manager is not active, nothing is sent and the message says why. While the manager is off, the settings offer "Remove choice".
- Before a run goes to an address that has not been checked, the plugin asks that server for its status. A server of the wrong kind gets neither the prompt nor an image.

### Added

- ComfyUI mode has four more tasks: "Variation" redraws an image with a change strength you set, "Sketch" follows the outlines of an image (ControlNet Canny), "Inpaint" redraws only the region you paint over, and "References" makes one image from several reference images. So far they have been tested only against a simulated ComfyUI server.
- Right-click menu entries for these tasks, shown in ComfyUI mode when the workflow folder holds a workflow for them.
- ComfyUI mode shows how much memory the server has free. The new setting "Unload models after each run" (off by default) asks ComfyUI to free it when a run ends.
- Plugin API: in ComfyUI mode, `generate()` accepts a reference image when the workflow folder holds a variation workflow; `capabilities.initImage` says so.
- Server mode says that masks and additional reference images need ComfyUI mode.

### Changed

- The command is now called "Open sidebar" (before: "Open image generator"). Its ID is unchanged, so a hotkey you set stays.
- In ComfyUI mode the negative prompt of the task "Generate" is locked, with the reason, when the workflow has no text node of its own for it.
- Image Playground is no longer described as running on your device; newer systems compute the image in Apple's Private Cloud Compute.

### Fixed

- "Insert" could cost the text of a note: if you switched notes while the image was being saved and Obsidian was slow to save or load, the text of a note that was also open in a second pane could be lost. The plugin now waits until the note is loaded and saved.
- "Insert" no longer puts the image into another note when you switch notes in the meantime. The image is saved, and a message names the file and says why no link was inserted.
- ComfyUI workflows for SDXL, Flux, SD3 and HiDream that use their own text nodes are recognized, and the prompt goes into all text fields of the node. Before, they were refused because no prompt node was found.
- When the chosen endpoint cannot be used, "Generate" shows the reason instead of doing nothing, and "Test connection" and the command `check-server` name it too.
- The panel and the plugin API follow when the LLM Endpoint Manager is switched on or off or changes an endpoint; a slow check of an old address no longer overwrites a newer result.
- Plugin API: `generate()` with a reference image in ComfyUI mode returns the measured size and the task `img2img`, and `generateImage()` asks an unreachable server once more by itself.
- The tabs in the sidebar no longer show a button background, and an invisible field that could make the settings page scroll sideways on phones is out of the way.
- "Insert" works while the sidebar has the focus, keeps selected text and does not cut into properties or code blocks.
- History entries that differ only in task, image, crop, strength or workflow no longer replace each other.
- Docs: every request the plugin sends is listed, button and setting names match the app, a note says that servers requiring an API key are not supported, and the README no longer claims that server mode sends a reference image unchanged (it is scaled and cropped to the chosen size first).

## [0.29.3] — 2026-12-23

### Fixed

- Docs: name every network connection, including ComfyUI mode and the reachability check on load.

## [0.29.2] — 2026-12-23

### Changed

- Requires Obsidian 1.16.2 or later.

### Fixed

- Docs and plugin description now say where images are computed for each engine (Apple may use Private Cloud Compute for Image Playground) and no longer call every mode on-device; all four engines are listed.

## [0.29.1] — 2026-12-22

### Changed

- README: settings screenshots updated.

## [0.29.0] — 2026-12-22

### Added

- "Sketch…" next to the reference image draws a sketch (with DrawPad if installed, otherwise the built-in canvas), saves it as PNG and uses it as the reference.
- The settings overview shows a warning when the server address is missing or the built-in model is not downloaded.

## [0.28.1] — 2026-12-13

### Changed

- New file names (image notes and upscaled images) follow the shared naming rules.
- Default steps in the settings is a number field instead of a slider.

### Fixed

- The vault root works as workflow folder.

## [0.28.0] — 2026-12-11

### Added

- CLI command `local-image-generator:history-clear delete` empties the generation history (`dry-run` reports how many entries); images and notes stay.
- A *Request a feature* button in the help line of the settings page opens a new GitHub issue.

### Changed

- Internal cleanup of the model download code and unused styles; downloaded models stay valid.

### Fixed

- Obsidian's settings search works again while the plugin is enabled (a settings row without a name made every search fail), and the description under Styles is now shown.

## [0.27.0] — 2026-12-06

### Changed

- The settings page is now an overview with sections (Engine, Output, Styles, Storage, Connection, Advanced) and a help line on top. Your saved styles are a list you can add to, edit and remove from. Stored values keep working; no keys change.
- The plugin code now lives in obsidian-kit as the app `local-image-generator` and is vendored into this repository; the plugin itself only mounts it and supplies the asset manifest of the built-in engine. Settings, commands, command-line actions and the plugin API v1 are unchanged. `styles.css` is generated from the app and the Kit blocks.

## [0.26.0] — 2026-12-05

### Added

- **Commands at the Obsidian command line.** `local-image-generator:status`, `:history`, `:workflows` and `:check-server`. All of them only read: no command generates an image, downloads or loads a model, or writes to the vault. `check-server` takes at most 240 seconds, also with the LLM Endpoint Manager in front, and names the reason when the manager yields no usable address. See *Command line* in the README.

### Changed

- Kit pins move to obsidian-kit 0.131.0 and code-kit 0.109.0; the blocks on the settings page that draw their own content (model row, endpoint section, workflow folder, presets) take the side padding and the divider of the neighbouring rows.

## [0.25.0] — 2026-12-02

### Fixed

- **ComfyUI settings: the *Workflow folder* field was missing from the settings page** (since 0.23.0). Only the list of detected files was drawn, so a new setup had no way to choose the folder. A folder already stored in your settings keeps working.

### Added

- **ComfyUI mode: edit or upscale an image from the context menu.** Right-click an image file in the file list or on its tab, or an image embedded in a note in the editor, and pick *Edit image with ComfyUI* or *Upscale image with ComfyUI*; the panel opens on that task with the file as template and nothing runs until you click. An entry appears only when your workflow folder holds a workflow for that task.

### Changed

- **Requires Obsidian 1.15.1 or newer** (was 1.11.4).
- The model row of the built-in engine in the settings now shows a status symbol with a word, a progress bar while downloading, *Retry* after an error, and a locked *Remove* with its reason while an image is being generated.
- Kit pins move to obsidian-kit 0.116.0 and code-kit 0.97.0; the settings page is drawn only from its declarative definitions, the image picker and the PNG encoding of the built-in engine use the shared Kit building blocks.

## [0.24.0] — 2026-12-01

### Changed

- Kit pins move to obsidian-kit 0.115.0 and code-kit 0.96.0; the tab bar uses the Kit overflow menu (no visible change with two tabs).
- On a phone, each button of the task switch (Generate, Edit, Upscale) is at least 44 × 44 px (Kit segmented control).
- A result note whose name is taken now gets ` 2`, ` 3` … (like other notes the plugins create) instead of `-2`; its name follows the File Name Sanitizer policy when that plugin is installed. Images keep `-2`.
- The elapsed time in the status line reads `00:05`, from one hour on `1:02:03` (was `0:05` and `61:01`).
- Opening the panel, the plugin settings, a saved note and creating folders go through the shared Kit building blocks; the workflow folder is watched for its own files only (a change in a subfolder no longer reloads the list), and a pending reload is cancelled when the plugin unloads.

### Fixed

- A prompt, negative prompt or model name that is a time such as `14:55` is quoted in the image note's properties (obsidian-kit 0.108.0).
- Two saves of an image or note with the same name at the same moment (for example the panel and another plugin through the API) no longer overwrite each other: the path is reserved between the check and the write (obsidian-kit 0.114.0).


## [0.23.2] — 2026-11-22

### Fixed

- ComfyUI edit and upscale: a workflow that also shows a preview (`PreviewImage`, for example of the template image) could return that preview as the result. A saved image (`SaveImage`) now wins over a preview; a workflow with previews only still works.
- ComfyUI workflow folder: a folder entered with a leading or trailing `/` was read, but files added, changed or deleted in it did not show up until a restart. Loading and watching now normalize the folder the same way, and a slow, older reload no longer overwrites a newer one.
- Panel: switching the task back and forth (*Generate* ↔ *Edit*) no longer resets a step count you set by hand; only choosing another workflow for the same task brings that workflow's steps.
- Plugin API: in a vault without a generate workflow, `generate({ task: "edit" })` and `upscale()` reported a ComfyUI server that is down as `failed`; readiness is now checked per task and says `unreachable`.
- Settings migration: a workflow file at the vault root (0.22 and earlier) now becomes the workflow folder `/` instead of leaving the folder empty.
- A mode switch at the very start of an edit or upscale run can no longer hand the job to another backend (where the instruction would have run as a plain prompt); the run fails with a clear message.

### Changed

- `comfy/reference-config.json` is now a template with placeholders, `comfy/reference-config.example.json`; `tools/vault-abgleich.mjs` reads your own values from `comfy/reference-config.local.json`, which git ignores, and refuses a missing file or a leftover placeholder with the keys named. Setup: `comfy/README.md`.

## [0.23.1] — 2026-11-22

### Fixed

- Plugin API, ComfyUI mode: `generate()` without a task now reports the generate workflow it ran with in `params.workflow`, so a note written by `save()` names it like a note from the panel (0.23.0 left the field empty).

## [0.23.0] — 2026-11-22

### Added

- **ComfyUI mode: a workflow folder instead of a single workflow file.** Settings → *Workflow folder* takes a vault folder; the plugin reads every `.json` file in it and recognizes its role from the graph — *generate* (a sampler with a sized latent, as before), *edit* (an image input that feeds the sampler's latent through a reference node, as in the FLUX.3 klein edit template) or *upscale* (an image input and an upscale model, no sampler). The settings list each file with its role, or with the reason it is not usable. A file you add, change or delete appears in the panel without a restart. An existing *Workflow file* setting is migrated: its folder becomes the workflow folder and the file stays selected.
- **Panel: task switch and workflow picker.** In ComfyUI mode a three-way switch (*Generate · Edit · Upscale*) and a *Workflow* dropdown sit above the prompt; the choice per task is remembered. Each task shows only the controls its workflow takes: *Edit* needs a template image and takes an instruction, seed and steps (no negative prompt, no size); *Upscale* takes only the template image. A task without a valid workflow in the folder stays selectable and says why in its tooltip and the status line.
- **Edit an image by instruction and upscale it (ComfyUI).** The template image is uploaded to ComfyUI (`/upload/image`) as PNG, named after its content hash, so the same image is never uploaded under two names. The result is a new file in your output folder, like a generated image. The result note records `task`, `workflow` and the source image, and the size **measured from the result** — an edit workflow resizes to about one megapixel, an upscaler multiplies by four. An upscale note carries no prompt, seed, steps or model (there is no recipe), the file is named `<source>-upscale.png`, and it does not go into the history; an edit does, and restoring it selects the same task and workflow. Upscaling refuses a template longer than 2048 px on its longest edge before uploading (the four-fold result would not survive the way back); scale it down or pick a crop. If the selected workflow file is missing or no longer usable, the status line names it and the file that runs instead.
- **Plugin API:** `status().capabilities.edit` and `.upscale`; `generate({ task: "edit", initImage, prompt })`; a new method `upscale({ image })` with its own result params (`task`, `workflow`, `width`, `height`, `created`); `save()` accepts both. A task the current mode can't do comes back as `{ ok: false, reason: "unsupported" }`. Additive: `apiVersion` stays 1, `ApiImage.params` keeps its type.
- **Reference workflows** for FLUX.3 klein, SDXL, SDXL with the pixel-art-xl LoRA, FLUX.3 klein edit and 4x-UltraSharp under `comfy/workflows/` (provenance in the README there).

### Changed

- ComfyUI mode rejects img2img workflows (image through `VAEEncode` into the latent) and ControlNet workflows with a plain-language reason instead of mistaking them for edit workflows; both are not supported in this version.
- An unchanged recipe now disables *Generate* in ComfyUI mode too (task, workflow and the values the task takes are compared); ComfyUI would have returned the cached image anyway.
- Upscale workflows without an `ImageScale` node before the upscaler are accepted, but the settings warn that Apple GPUs produce stripes without it.

## [0.22.1] — 2026-11-20

### Fixed

- **img2img against Draw Things works again for any template image.** Draw Things refuses a template whose pixel size differs from the chosen size (HTTP 422, "init_images height doesn't match …", measured with app 26.1020.0); until now the plugin sent the file unchanged, so a run with a template failed unless the image happened to have exactly the selected size. The plugin now scales the template (or the chosen crop) to the selected size before sending, centred and without distortion, as the built-in engine already did. A template that already has the selected size and no crop is sent as it is.
- Result notes no longer write a link that points at the wrong file when the image path (or the path of the template image) contains `#`, `^`, `[`, `]` or `|`: Obsidian allows those characters in names, but a wikilink breaks at them. The path is then written as plain text, and the image is embedded as `![](<path>)`.

### Changed

- The crop dialog's frame is positioned through CSS custom properties (shared library update); the matching rule is in `styles.css`.
- Turning the LLM endpoint manager on or off while Obsidian runs is noticed within two seconds (shared library update).

## [0.22.0] — 2026-11-14

### Changed

- Settings, **Advanced → Download source**: the address is now checked. Only https addresses and local http addresses (127.0.0.1, localhost, [::1]) are accepted; anything else is refused with a notice and the previous value stays. A value in `data.json` that does not pass falls back to the default. Until now any text was taken as the source of the model files (the checksums still bind the downloaded bytes). The address is joined to the file path by the shared library function `joinAssetUrl` instead of a private copy.
- History list: the one-line label of a prompt is now cut by the shared library function (`chatTitle` from code-kit) instead of a private copy. Prompts without emoji look exactly as before. The cut now counts characters, not UTF-16 units, so an emoji at the cut is never split in half (before, it could leave a broken character before the ellipsis). A prompt that is only whitespace still shows an empty label.

## [0.21.2] — 2026-10-25

### Changed

- The model row in the settings and the README now say that the downloaded model is stored once per Obsidian profile and shared by all vaults.

## [0.21.1] — 2026-10-25

### Fixed

- **In a narrow generate panel, the labels of the sliders no longer sit one line off their sliders.** Steps, guidance, change strength and seed were separate items of one wrapping row; at 300 px the row wrapped behind the value, so the next label landed at the end of the line, next to the wrong slider. Each group is now one grid line (label, slider, value) at every width; the panel is a little taller in a wide sidebar.

### Changed

- Vendored `obsidian-kit` 0.69.1 (was 0.61.0) and `code-kit` 0.36.0 (was 0.28.0); the crop dialog, its image drawing and the ComfyUI progress socket no longer carry their own pins. Nothing is visible: the dimming around the crop frame was already a dark overlay (55 % black) in both themes; it now comes from the kit's own variable (`--okit-crop-scrim`, same default) instead of a local override. The other changes in these releases (Claude API provider, loose number parsing, frontmatter link text, a new endpoint-list role, the Endpoint Manager plugin API) concern other plugins.

## [0.21.0] — 2026-10-23

### Changed

- **The crop dialog now works with the keyboard.** The frame is focusable (Tab): the arrow keys move it by 1 % of the shorter image side, Shift+arrow by ten times that. The corner handle is a slider for screen readers: the arrow keys resize the frame (right or up = larger, left or down = smaller). The labels read "drag or use the arrow keys". Esc still closes the dialog.
- **The crop dialog draws its focus ring inside the frame** (no second dark edge next to the frame where it touches the image border), and **the corner handle sits fully inside the frame** (16 px, was 14 px and stuck out by 6 px, so the image border cut it off when the frame reached the edge).
- **OK in the crop dialog only works once the image is loaded** (there is no frame before that).
- The dimming around the frame stays the same dark overlay as before in both themes; only the dialog's code changed (it now comes from `obsidian-kit` 0.66.2 and `code-kit` 0.34.0, taken for the crop module only, the other vendored modules keep their pins).

## [0.20.0] — 2026-10-18

### Added

- **Choose which part of the reference image is used (img2img).** A new **Crop…** button next to the reference opens the picture with a square frame; drag the frame to move it, drag its corner to resize it, **OK** to apply, **Whole image** to go back to the old behaviour. Built-in engine and server now work on exactly the part you chose (the server receives the cut-out image instead of deciding for itself). The result note records it as `init_crop` (x, y, width, height relative to the original), and a history entry restores it with the reference. Without a choice nothing changes. Other plugins can pass `initCrop` to `generate()`; `status` stays at API version 1 (additive field, also reported back in the returned parameters).

- **ComfyUI shows real progress.** In ComfyUI mode the status line now shows a percentage while the image is computed, instead of counting seconds. The plugin listens on ComfyUI's WebSocket for the progress of its own job (other jobs in a shared queue are ignored). It needs a ComfyUI that accepts the connection from Obsidian, for example version 0.37 started with `--enable-cors-header app://obsidian.md`; with an older or differently configured server nothing changes: the status line counts seconds as before and the image arrives as before. Measured against a real ComfyUI 0.37: the connection from Obsidian opens.

## [0.19.1] — 2026-10-16

### Changed

- Vendored `obsidian-kit` 0.61.0 (was 0.60.1) and `code-kit` 0.28.0 (was 0.27.1). Nothing is visible: this plugin has no chat; the changes in these releases concern the language-model plugins (Gemma 4 thinking, Claude profile, tool-argument check), the Endpoint Manager subscription (the plugin does not subscribe to it) and the keychain adapter (not used here).

### Fixed

- Other plugins that ask this plugin whether it is ready (for example the image button in Yijing Oracle) now get the real answer right after Obsidian starts. Before, the first answer said "server unreachable" (or "not set up") while the plugin was still checking the server and reading the ComfyUI workflow, although everything was set up; it turned to "ready" a moment later. The plugin now waits for that check for up to one second when it loads. A server that does not answer holds the start back for that second at most.

## [0.19.0] — 2026-10-14

### Added

- **Other plugins can read your style presets.** The plugin API's `status()` now carries `presets` (`{ id, label, suffix }` of the style chips under the prompt), so a plugin such as a slide editor can offer them instead of keeping a second list. A copy; the list can change between two calls. The API version stays 1.

### Changed

- Kit pins raised again, to `obsidian-kit` 0.60.1 and `code-kit` 0.27.1. Of the skipped kit releases only the modules named in the next entries reach this plugin; settings, panels and notes are otherwise unchanged.
- **File sizes in the download status and the empty state count in thousands, as the kit does:** below 100 they carry one decimal ("85.0 MB" instead of "85 MB"), a size under 1 MB reads in KB ("530 KB" instead of "1 MB"), and the German interface uses a decimal comma ("1,7 GB"). Gigabytes and sizes from 100 MB up look as before.
- The image bytes of a generated picture are decoded by the kit (`dataUrlToBytes`, `base64ToBytes`) and the file-name and `created` timestamps come from the kit's local-time helpers; both give the same output as before. A broken data URL now stops with a message saying what is wrong instead of producing garbage bytes.
- Kit pins raised to `obsidian-kit` 0.59.0 and `code-kit` 0.24.0 (from 0.56.0 and 0.23.0). Nothing in the plugin's settings, panels or generated notes changes. Of the skipped kit releases, the endpoint list (adjusted buttons per row, 0.59.0), the streaming answer area, the "Request" section and the embedding list do not exist in this plugin; the new test helpers, build step and busy guard of 0.57.0 to 0.59.0 and code-kit 0.24.0 are not used here.
- With the LLM Endpoint Manager installed, the endpoint row in Settings is now built without the model row by the shared endpoint source itself (`modelRow: false`, obsidian-kit 0.59.0) instead of removing it from the page afterwards. The Settings page looks the same: the server chooses the model, so there is nothing to pick. The four texts only that row used are gone from the plugin.

## [0.18.2] — 2026-10-12

### Changed

- Kit pins raised to `obsidian-kit` 0.56.0 and `code-kit` 0.23.0 (from 0.51.3 and 0.15.4). Nothing in the plugin's settings, panels or generated notes changes. Of the skipped kit releases, only the endpoint resolution reaches this plugin: with the endpoint manager installed it resolves the image endpoint as before; the global "local model" fallback of the shared endpoint source is gone (obsidian-kit 0.55.0), which this plugin never read. The sampling-profile response check now cuts `<think>` blocks in linear time (code-kit 0.22.0) and the key-redaction rules got broader (code-kit 0.18.0/0.21.0); this plugin vendors the module but sends no chat requests, so neither is visible here.

## [0.18.1] — 2026-10-10

### Changed

- The two settings screenshots in the README now show the current Settings page, including the Help row.

## [0.18.0] — 2026-10-09

### Changed

- **Needs Obsidian 1.11.4 or newer** (`minAppVersion` was 1.8.7). The shared connection kit it now builds on uses Obsidian's secret storage; this plugin stores no keys itself, and nothing else changes for you.
- Kit 0.51.2 / code-kit 0.15.0. The Backend and manager-endpoint settings behave as before.

## [0.17.1] — 2026-10-03

### Changed

- Internal design notes moved out of the repository; the user documentation is unchanged.

## [0.17.0] — 2026-10-02

### Added

- The GitHub release now also carries a ready-to-unpack `local-image-generator.zip` (the plugin folder with `main.js`, `manifest.json` and `styles.css`) and a `checksums.sha256` file. For a manual install, download the zip and unpack it into `.obsidian/plugins/` instead of creating the folder and saving three files by hand.
- **A fourth backend: Image Playground — the only one that works on mobile.** Built-in, Server and ComfyUI all need a desktop Obsidian install with either a GPU or a reachable local server; Image Playground runs entirely on-device through Apple's Image Playground via a Shortcut (`Generate Image (Obsidian)` by default, editable in settings) and is the plugin's first mode usable on iPhone/iPad. Requires iOS/macOS 26+ and Apple Intelligence. Only stylized output (animation, illustration, sketch), never photorealistic images — no negative prompt, no size control, no CFG, no starting image (img2img). The generated file is saved through the same attachment logic as the other three backends, no separate output-folder setting. `isDesktopOnly` is now `false`; the other three backends degrade visibly (not silently) when they cannot reach a GPU or a server, on mobile or otherwise. See [Setting up Image Playground](README.md#setting-up-image-playground-mobile) and the central guide at [jkaindl.de/uplink/apple-shortcuts](https://jkaindl.de/uplink/apple-shortcuts/).
- **`generateImage(prompt, opts)` — a new, simpler public API alongside the existing one.** In addition to `app.plugins.plugins["local-image-generator"].api`'s existing `status()`/`generate()`/`save()`/`recheck()` contract (unchanged, still `apiVersion: 1`), the same object now also implements the vendored `image-gen-provider` contract (`obsidian-kit`'s cross-plugin pattern for capability owners): `generateImage(prompt, { targetFolder }) → Promise<string | { error, message }>`. It abstracts over all four backends — whichever one is active — and writes into a folder the *caller* names, not this plugin's own output-folder setting, so a consuming plugin's images don't land mixed into this user's own folder. Errors are returned as values, never thrown.

## [0.16.0] — 2026-09-26

### Added

- **Help row at the top of the settings**, with links to the documentation and the issue tracker (the `bug` button). It is the first row of the tab, above the Engine section.

### Changed

- **The ComfyUI hints now name both default ports.** The standalone ComfyUI listens on 8188, the ComfyUI desktop app on 8000; the settings row, the status line and the empty state used to mention only 8188, so anyone running the desktop app saw an address that could never answer. The placeholder in the field stays `http://127.0.0.1:8188`.

## [0.15.0] — 2026-09-24

### Changed

- **Server and ComfyUI endpoints can now come from the LLM Endpoint Manager plugin, if installed — two independent roles at the same manager, not two settings fields.** Without the manager, nothing changes: the single `endpoint` field remains the one source for both modes, exactly as before (no migration, existing values stay valid). With the manager installed, the settings row for the server field shows the Kit's endpoint-source picker instead (capability `image`); the server mode and the ComfyUI mode each keep their own choice against the manager (`serverEndpointChoice` / `comfyEndpointChoice`), so picking a Draw Things endpoint for one mode does not affect the other. The plain text field remains as the fallback shown when the manager is absent or later disabled.
- **`authorUrl` in the manifest points to the GitHub profile again.**

## [0.14.0] — 2026-09-07

### Added

- **`generate()` can be cancelled: `ApiRequest.signal` takes an `AbortSignal`.** A cancelled run comes back as `{ ok: false, reason: "aborted" }`. Additive — a consumer that does not pass a signal never sees the new value, and `apiVersion` stays 1 (same pattern as `recheck()` in 0.10.0).

  **What "cancel" means depends on the mode, and the difference is a promise, not an accident.** In **built-in** mode it is a real stop: the diffusion loop checks between two steps and stops computing, and the VAE decoder — the single most expensive step — never runs. In **server** and **ComfyUI** mode it only ends the *waiting*: the server finishes the image, you just stop looking at it. Obsidian's `requestUrl` knows neither abort nor timeout, so there is no way to take back an HTTP call that is already in flight, and ComfyUI's `/interrupt` would reach into a queue that may hold other people's jobs.

  Practical consequence for a batch (the case this came from — generating every image slot in a slide deck): cancelling lets the *current* image finish on the server, but the *next* one never starts. Model loading is not interruptible either way — ORT offers no abort for `InferenceSession.create`.

### Changed

- **Documented, not changed: the built-in SD-Turbo is not monotonic at low step counts.** Turning the strength slider up does not always move you further from the reference image — measured at 4 steps, 0.625 came out *further* from the original than 0.75. That is a property of the model: SD-Turbo is distilled onto exactly four noise levels, and of those three values only 0.625 lands between two of them, where the model runs slightly out of distribution. It behaved this way before 0.12 as well; the old per-step rounding merely made the value unreachable. SDXL-Turbo does not show it, and the effect shrinks as you raise the step count. Both READMEs now say so instead of leaving you to wonder.

## [0.13.0] — 2026-09-06

### Added

- **A third backend: ComfyUI.** Point the plugin at a running ComfyUI server, hand it a workflow you exported in the API format (Save (API Format) in ComfyUI's menu, as a file in your vault), and it patches that workflow before every run instead of building a graph from scratch — your prompt, negative prompt, seed, steps and size go into the nodes the workflow itself names; everything else (sampler, scheduler, LoRAs, upscalers) stays exactly as you built it. This is the point of the mode: your workflow keeps doing whatever it does, the plugin only fills in what it fills in. Client and workflow inspection are carried over from `yijing-oracle`, not built from scratch (`src/core/comfy/client.ts`, `src/core/comfy/workflow.ts`). One thing to know when switching from server mode: **the endpoint field is shared between the two modes.** Your Draw Things / AUTOMATIC1111 address stays in it, and it will answer — just not to ComfyUI's API. ComfyUI listens on port 8188 by default; the settings row and the panel's empty state say so in this mode.

### What ComfyUI mode does not do (on purpose)

Read this before switching, not after a run comes back looking wrong:

- **No img2img.** The reference-image row and "Save & use as template" stay hidden in this mode. Feeding a template through a ComfyUI graph means adding a `LoadImage`/VAE-encode chain to the workflow itself — nothing this plugin can patch into an arbitrary graph.
- **No progress bar — the status line counts seconds instead.** ComfyUI reports live progress over a WebSocket, and that socket is not used here: ComfyUI 0.30.0 rejects a WebSocket connection opened from inside Obsidian's renderer with a 403, because the request's `Origin` (`app://obsidian.md`) does not match the ComfyUI host. The plugin polls the ordinary history endpoint instead and shows elapsed time, the same fallback already used for servers (like Draw Things) that do not expose `/sdapi/v1/progress`.
- **No CFG slider.** `patchWorkflow` deliberately does not touch CFG, sampler, scheduler, LoRA or upscaler nodes — those belong to whoever built the workflow. The negative-prompt field IS available, because the negative-prompt node is part of how the plugin recognizes a usable workflow in the first place.
- **No CFG in the result note either — the field is left out, not filled with a guess.** Because the plugin does not set CFG, it does not claim one: a result note from a ComfyUI run carries no `cfg:` line at all, the same way it carries no `denoising:` line for a txt2img run. Writing `cfg: 1` there would have been an invented value — anyone reproducing the image would set their workflow to 1 and get a different picture. Built-in mode still writes `cfg: 1`, because there it is true: SD-Turbo is distilled and has no guidance. (API consumers: `ApiParams.cfg` can now be `null`, meaning "determined by the backend, not by the plugin". `apiVersion` stays 1 — this is additive.)
- **`width` and `height` in the result note are the size the plugin ASKED for, not necessarily the size of the file.** They are written into the workflow's latent node; what a later node in your graph does with that is your graph's business. Upscaler chains are the normal case in ComfyUI, so a note may well say 768×768 next to a 3072×3072 image. This is not fixable from here without reading the image back and second-guessing the workflow — treat those two fields as "what went in", the same way `model` in server mode is whatever the server reports rather than something the plugin chose.
- **A workflow without a plain `steps` field on its sampler, or without `width`/`height` on its latent node, is rejected outright** — not silently run with a guessed step count or size. `SamplerCustom` nodes commonly wire `steps` through a separate scheduler/sigma node instead of taking it as a direct number, and some latent nodes (an upscale node fed from an `EmptyLatentImage` further upstream, for instance) have no size fields of their own. Either shape fails to load with a specific message naming what is missing, rather than writing a result note with an invented number. Fix it by pointing the plugin at a workflow built around a plain `KSampler`/`KSamplerAdvanced` with an `EmptyLatentImage` node feeding it directly.

### Note for API consumers

`ApiStatus.engine` can now report `"comfy"`, in addition to `"builtin"` and `"server"`. `apiVersion` stays 1 — this is an additive change, not a breaking one. A ComfyUI backend without a usable workflow reports `ready: false` with `reason: "not-configured"`, the same reason a server backend reports without an endpoint.

`ApiParams.cfg` is now `number | null`. `null` means the plugin did not determine the value — it happens only in ComfyUI mode, where the workflow carries its own CFG. If you write the returned params into a note of your own, leave the field out when it is `null` rather than substituting a number; that is exactly what this plugin's own result note does. Built-in and server mode are unchanged (`1` and the requested value).

## [0.12.1] — 2026-09-05

### Added

- **Large image sizes in server mode** — 2048×1152, 1152×2048 and 2048×2048 join the size dropdown, so a desktop wallpaper is now possible with a server that can render at that scale (Draw Things with Flux, for example). The limit had been sitting in the plugin's own size list, not in the backend: server mode always accepted any size, the dropdown just never offered one above 1024. Every edge is a multiple of 64 — latents are one eighth of the image and the UNet has three downsampling stages. That is why the list has 2048×1152 rather than 1920×1080. The built-in engine is unaffected: it takes its sizes from the model catalogue, and a request for a larger one is still clamped to what the active model can actually render.

## [0.12.0] — 2026-09-05

### Changed

- **The denoising slider is now continuous in the built-in engine.** Until 0.11 the value snapped to one of `steps` entry points — with the default of 4 steps that meant 0.25, 0.5, 0.75 or 1.0, and a requested 0.65 silently became 0.75. The engine now interpolates its entry point, so the value you set is the value that is used and the value the result note records. Exact former snap points still produce byte-identical images from the engine and through the API — but *reloading an older recipe through the slider* can shift it: a 0.11 recipe made with 3 steps carries 0.333 or 0.667, and the slider's new 0.05 grid snaps those to 0.35 and 0.65.
- **`denoising: 0` now really leaves the template alone.** Setting the slider to its left end (or sending `denoising: 0` through the API) used to mean "one diffusion step at a noise level of zero" — which is a division by zero, and produced a completely black image with no error at all. The built-in engine now skips the diffusion run entirely at 0 and returns the template itself (through the VAE round-trip). The value is honest either way: 0 changes nothing, and it says so.
- **The panel's denoising slider itself is now fine-grained too.** It used to set its own `min`/`step` DOM attributes from the same per-step raster, so the browser clamped the value even after the engine could already use it exactly. It now takes the same 0–1 range in 0.05 steps as the server backend.
- **The built-in models accept up to 8 steps** (was 4); the default stays at 4. Measured on 84 runs: 4 → 8 adds real detail for about one extra second, while 12 and above push SD-Turbo into over-sharpening.

### Note for API consumers

`capabilities().maxSteps` now reports 8. A request with `denoising: 0.65` returns 0.65 instead of 0.75 — closer to what you asked for, never further away. `denoising: 0` returns the template through a VAE round-trip instead of a black image — visually the template, not a byte-identical copy of it. `apiVersion` stays 1.

## [0.11.2] — 2026-09-03

### Fixed

- **The model dropdown in the panel now has a visible label.** It sat unlabelled next to the size dropdown, which has one — a control without an accessible label is the same problem as an icon-only button. The label hides together with the dropdown: a label without its control is worse than none, because it claims a setting that is not there.
- **Switching from the built-in engine back to the server now waits for the GPU sessions to be released** instead of letting the disposal run unobserved. Switching straight back would otherwise build a second set of sessions alongside ones that were not free yet. The equivalent path when changing models already waited; the two had drifted apart.

## [0.11.1] — 2026-09-02

### Fixed

- **The download prompt names what the click actually costs.** Since 0.11 made the VAE encoder a required part, an installation from 0.6–0.10 counts as "not downloaded" even though only that one file is missing — yet the panel, the button and the confirmation dialog all announced the model's FULL size. An SDXL-Turbo user read "7.1 GB" for a 137 MB download (SD-Turbo: "2.6 GB" for 68 MB) and might reasonably have cancelled. All three now say what is missing, with the total kept as context ("137 MB of 7.1 GB"); the warning about the GPU needing roughly double the model size on the first image stays in both cases, because the first image still loads the whole model. The wording falls back to the total whenever the missing amount is unmeasured or *reads* the same as the total — "2.6 GB of 2.6 GB" would be noise, and a guessed partial figure would be worse.

## [0.11.0] — 2026-08-30

### Added

- **img2img in the built-in engine.** Both bundled models (SD-Turbo, SDXL-Turbo) can now start from a reference image, powered by a newly shipped VAE encoder per model (SD-Turbo fp16 ≈ 68 MB; SDXL-Turbo fp32 ≈ 137 MB — its activations exceed the fp16 range by ~7×, measured, same class of issue as its decoder). The template row, vault picker and "Save & use as template" now work in both modes; the Provider API accepts `initImage` in built-in mode too (`apiVersion` stays 1). Built-in mode center-crops the reference to the model's square input size before encoding it; server mode hands the file to the server unscaled and unchanged.
- **Denoising snaps to real steps in built-in mode.** With `steps` diffusion steps there are only `steps` meaningful entry points; the slider snaps to that raster ({1/steps … 1}) and the note/history/API report the EFFECTIVE value that was computed — never a wish that was silently rounded. Server mode keeps its continuous 0–1 slider.

### Fixed

- **Concurrent ORT session creation race.** The WebGPU execution provider only supports one `InferenceSession.create` at a time; loading model parts in parallel could throw `another WebGPU EP inference session is being created`. Session creation is now serialized (buffers still load in parallel), and the creation chain resets after a session-build timeout so a single hung build can no longer block every later attempt.

### Changed

- **Existing installations will show the Download button again after this update** — only the missing VAE encoder is fetched (≈ 68 MB for SD-Turbo, ≈ 137 MB for SDXL-Turbo); all cached files are reused. The confirmation dialog shows the model's total size, not the missing bytes. Totals are now ≈ 2.6 GB (SD-Turbo) and ≈ 7.1 GB (SDXL-Turbo).

## [0.10.0] — 2026-08-30

### Added

- **`api.recheck()` for consuming plugins.** `status()` is synchronous and makes no network call, so a server that comes up *after* Obsidian started leaves it reporting a stale `unreachable` — and `generate()` refusing — until the user reopens the panel. `recheck()` makes one network call and returns the fresh status, which lets a consumer recover on its own. Additive, so `apiVersion` stays `1`; in built-in mode it is deliberately a no-op that returns the current status, because there is no remote state that could have changed.

## [0.9.0] — 2026-08-25

### Added

- **SDXL-Turbo as a second built-in model**, alongside SD-Turbo, chosen from a dropdown in the settings and in the generator panel — sharper output, up to 1024×1024, at the cost of a larger download (≈ 7.0 GB) and a higher GPU-memory peak during loading (≈ 13 GB). The panel's size picker now offers whichever sizes the active model actually supports; the four-session pipeline (two text encoders, UNet, VAE decoder) and its own tokenizer pair are this plugin's own ONNX conversion of the official `stabilityai/sdxl-turbo` weights.
- A confirmation dialog before downloading any model other than the default, naming its size and the peak-memory note above — cancelling starts no download.
- The model's UNet (≈ 5.1 GB) exceeds both ONNX's and the browser's single-file/single-buffer limits, so the conversion pipeline now stripes it across 13 external-data buckets (`tools/convert/split_external_data.py`) that the engine reassembles at load.

### Fixed

- **SDXL-Turbo produced a pure black image, with no error.** Its VAE decoder's activations exceed fp16's range under the WebGPU execution provider (max 65504 → Inf → NaN in the entire output), which renders as solid black — a valid PNG at the right size, so nothing else in the pipeline noticed. The CPU execution provider doesn't show this at all, which is why it stayed hidden through Node-side testing. The VAE decoder now ships in fp32 while everything else in the model stays fp16 (+99 MB, 198 MB vs. 99 MB; a few hundred milliseconds slower per image). A new, deliberately expensive smoke check now generates a real image with SDXL-Turbo and asserts it isn't a uniform color, so a similar precision regression fails loudly instead of shipping silently.
- **The panel understated an SDXL-Turbo download by 4.5 GB.** The "not downloaded" empty state and its download button always sized and named themselves after the *default* model (SD-Turbo, 2.5 GB), never the one actually selected — with SDXL-Turbo chosen and not yet cached, the button read "Download model (2.5 GB)" and fetched 7.0 GB. Both now read the selected model.
- A session build that fails with a recognizable out-of-memory signal now shows a readable status-line message ("not enough memory for this model") instead of the raw runtime error. The classifier is a best-effort heuristic over the error text (no reliable in-browser OOM signal is measured for the WebGPU path, only a neighboring WASM-EP case); when it misses, the previous raw-message behavior applies unchanged — never a stuck spinner either way, since any failed session build already surfaced as an error before this change.
- **A session build that never resolves or rejects** (the historical jsep/asyncify silent hang that motivated this plugin's watchdog in the first place) now fails after 5 minutes with a readable status-line message, instead of leaving the panel stuck on "Loading model into GPU…" forever. Together with the previous two entries this closes the two-backend design's robustness section (§8) in full.
- `npm run assets:upload`'s precondition now checks that **both** catalog models are present in `dist-assets/` before uploading, not just SD-Turbo.

## [0.8.0] — 2026-08-23

### Added

- **Start from an existing image (img2img)** in server mode: choose a reference image from your vault, or turn a result you just made into one with **Save & use as reference**, and set how far the model may move away from it. Result notes record `denoising` and link the reference; the History tab restores both — but only if the reference file still exists, so a recipe never silently comes back as a plain text-to-image run.
- The reference row is absent in built-in mode, where SD-Turbo cannot do it, and the strength slider only appears once a reference is actually set.
- Plugin API: `generate()` accepts `initImage` (base64) and `denoising`, `status().capabilities.initImage` says whether the active backend can honour them, and the returned params carry `denoising`. This is additive — `apiVersion` stays `1`.

### Fixed

- A run started by *another* plugin that fails no longer appears in the panel as if your own generation had failed. The status line simply returns to idle — the same way it already did when someone else's run succeeded. The calling plugin receives the error and reports it.
- The plugin API's `save()` now refuses parameters whose timestamp or seed it cannot read, instead of building a file name out of them. A misbehaving consumer can no longer shape a vault path like `lig-NaNNaNNaN-NaNNaNNaN-s7.png`.

## [0.7.0] — 2026-08-22

### Added

- Provider-API for other Obsidian plugins: `status()`, `generate()`, `save()` via `app.plugins.plugins["local-image-generator"].api` (version 1). Generation and vault writes are separate calls, so a consumer can show the image before asking to save it.
- A run started by another plugin is now visible in the panel and blocks Generate while it lasts; its result stays out of your image view and history.

### Changed

- The timestamp on a generated image is now set at the start of the run, not at the end. This means the creation time in a result note, the history entry, and the filename carry the moment the generation was **requested**, not the moment it finished — in server mode that is seconds, in built-in mode it can be minutes. The change ensures the panel and the plugin API report the same timestamp, since both use the same hardening source.

## [0.6.1] — 2026-08-21

### Changed

- The built-in model is now downloaded from `huggingface.co/johannes-kaindl/local-image-generator-models` — the same name as the plugin's author profile on GitHub, so the source of a 2.5 GB download can be matched against the person who publishes the plugin. Existing installs keep the repository they were configured with and are unaffected; the previous location stays online. You can point `Download source` anywhere, and files already downloaded stay valid either way — they are keyed by checksum, not by URL.
- The hub's tab bar (Generate / History) now follows the shared kit styling: tabs size themselves to their labels and wrap instead of shrinking, the active one is marked by an underline and a hover state instead of bold text, and the spacing comes from the theme's own variables rather than fixed pixels.
- Each panel now scrolls on its own instead of scrolling the whole view.
- The tabs follow the ARIA tabs pattern: Left/Right/Home/End move between them, and only the active tab is a tab stop — reaching the inactive one now uses the arrow keys instead of Tab.

### Fixed

- With the built-in engine, the **negative prompt field was still shown** even though SD-Turbo ignores it — an input that did nothing. The panel had marked the row as hidden all along; a later stylesheet rule silently won over the one that hides it. CFG and the size picker were unaffected, which is why this looked like a deliberate choice rather than a bug.
- With the built-in engine, the **step count next to the slider could read 20** while the slider sat at its maximum of 4 and generation correctly used 4. Only the label was wrong, but it contradicted both the slider and the result.
- A cancelled or restarted model download could write a partial file back into the cache: the cache entry was deleted while the write for it was still in flight. The delete now waits for that write to settle.
- Cancelling a download no longer risks hanging: the cancel waited on a stream branch that only resolves once the other branch is cancelled too.
- A cancel that arrives between two chunks is now seen right away instead of surfacing only when the stall timeout hits.
- A truncated download is now reported as `download incomplete` rather than as a checksum mismatch, and the size is checked against the server's `content-length` as well as against the size pinned in the plugin.
- A workspace layout holding an unknown tab id left the hub blank (every panel hidden). An unknown id is now ignored.

### Internal

- Four local modules were replaced by their obsidian-kit 0.27.0 originals (settings schema, SHA-256, the cache streaming core, the hub) via `tools/sync-kit.sh`. The behaviour changes above are what those originals brought with them; none of them was covered by an existing test.

## [0.6.0] — 2026-08-19

### Added

- **The built-in engine is back — without any external software.** A new **Engine** setting chooses between *Built-in (SD-Turbo)* and *Server (Draw Things / A1111)*. Built-in is the default for new installs: SD-Turbo runs on your GPU inside Obsidian through onnxruntime-web/WebGPU. The model (≈ 2.5 GB: text encoder, UNet, VAE decoder, tokenizer) plus the ONNX Runtime WASM are downloaded **only when you click Download** — from the panel or the settings — streamed into the browser's Cache API outside your vault, and every file is verified against a SHA-256 pinned in the plugin before use. Cancel keeps finished files; **Remove** deletes them all. The model files are the plugin's **own ONNX conversion** of the official `stabilityai/sd-turbo` weights (fp16 weights, fp32 inputs/outputs; `tools/convert-sd-turbo.sh`, reproducible, no third-party conversion) under the Stability AI Community License, published in the plugin's model repository on Hugging Face together with license and notice. Measured on an M5 Pro: first image 19.5 s (8 s of that is loading the model into the GPU, shown as its own phase), warm images in about 10 s.
- In built-in mode the panel shows only what SD-Turbo honours — prompt, steps (1–4), seed, style chips — and hides negative prompt, CFG and the size picker; the result note records `model: sd-turbo`, `cfg: 1` and 512 × 512. Switching to a server brings the full controls back.
- **Advanced → Download source** lets you point the model download at a mirror or a local server; downloaded files stay valid regardless of the URL.
- Existing 0.5 users with a server endpoint configured stay in server mode after the update; everyone else starts with the built-in engine.
- The GUI smoke gained four checks for the built-in engine (mode switch, download via the panel button, image + note with `model: sd-turbo`, switching back) — run against a local asset server (`npm run smoke:assets`) with the plugin's own conversion.
- The README now shows the plugin instead of describing it: a full-window shot with a generated image, the generator panel, the style chips, the history list, a result note with its recipe in the frontmatter, and the settings tab. All six are produced by `npm run shots`, a tracked recipe that drives a running Obsidian — not by hand, so they can be renewed when the UI changes. The three motifs that show a generated image were recorded against a real image server with fixed seeds, so a second run yields the same pictures.

### Changed

- The progress poll stops asking after the first `404` on `/sdapi/v1/progress`. Draw Things does not implement that endpoint, so on a four-minute FLUX run the plugin fired roughly 240 requests that were guaranteed to fail — against a server busy rendering. The status line still counts seconds; a timeout or a `5xx` is treated as transient and keeps polling.
- Internal: the GUI smoke driver no longer dies on a missing image server. It probes reachability up front and says what is missing; `--quick` then runs the checks that do not need a server and lists the rest as skipped rather than failed. A server that answers *wrongly* is still an abort — that is a finding, not a missing prerequisite.

### Fixed

- Internal: two smoke checks treated a reported failure as progress. Check 5 ("a run starts visibly") only tested "status text is not Ready", which an error message satisfies, and check 7 waited out its full deadline — twenty minutes in the run that surfaced this — while the reason sat in the status line the whole time. Both now have a second exit: a failure the plugin reports is quoted, not waited out.
- Internal: the settings-search check (12) could not detect the very defect it was written for. It treated a missing `getSettingDefinitions()` as "skipped", and its type guard was dead code — Obsidian 1.13 supplies the method on `PluginSettingTab` itself, so the check was always true. It now tests whether the plugin defines it, and reports a miss as red.

## [0.5.2] — 2026-08-14

### Changed

- Internal: the two HTTP helpers share one `withTimeout` from the bundled kit instead of each carrying its own `Promise.race`. No behaviour change.
- Internal: the release script now refuses to build unless `HEAD` sits on the tag being released and the tree is clean — a build from a moved working tree can otherwise ship code the tag does not contain.

### Note

- The `main.js` asset of the 0.5.1 GitHub release was replaced shortly after publication. The original upload had been built from a working tree that had moved past the tag, so it contained code absent from `0.5.1`. The replacement is a clean `npm ci` build of the tagged source, byte-identical under Node 20 and Node 24. The Forgejo release was unaffected.

## [0.5.1] — 2026-08-06

### Changed

- **Settings now appear in Obsidian's settings search** (1.13 and later). The settings tab was migrated to the declarative settings API: a single `getSettingDefinitions()` describes every row, and the classic imperative renderer draws that same structure as a fallback for Obsidian 1.8.7–1.12. Nothing about the visible settings changes; they just became findable by typing their name instead of only by opening the tab. This was the one warning that kept the 0.5.0 store review at "Satisfactory" instead of "Passed".
- The two folder fields (image output, note output) use Obsidian's own folder suggester on 1.13 and later, and the plugin's bundled one below that.

## [0.5.0] — 2026-08-06

### Breaking

- **In-process image generation is gone.** Both the SD-Turbo engine (ONNX/WebGPU, running inside the plugin) and the FLUX.2 klein 4B engine (via a local `mflux` child process) have been removed entirely, along with the model catalog that drove them. The plugin now requires a **separately running local A1111-compatible image server** — [Draw Things](https://drawthings.ai/), [AUTOMATIC1111](https://github.com/AUTOMATIC1111/stable-diffusion-webui), [Forge](https://github.com/lllyasviel/stable-diffusion-webui-forge), or [SD.Next](https://github.com/vladmandic/sdnext) — configured via a new **Server endpoint** setting. See the rewritten README for setup instructions.

### Added

- **Thin-client architecture**: the plugin talks to `/sdapi/v1/txt2img`, `/sdapi/v1/options`, and `/sdapi/v1/progress` over HTTP instead of running a model in-process. Model choice now lives entirely in the server app; the plugin sends generic parameters and shows the server's active model as a status hint.
- **Real negative prompt and CFG (guidance scale) controls** — previously impossible, since both old models (SD-Turbo, FLUX.2 klein 4B) were guidance-distilled and didn't support them meaningfully. Server-hosted models generally do.
- Generic **size** (7 curated aspect ratios), **steps** (1–50) and **CFG** (1–15) controls replace the old per-model catalog and its fixed SD-Turbo resolution / FLUX.2-only size dropdown.
- **Test connection** button in settings, checking reachability and reporting the server's active model.
- **Legacy-cache cleanup**: upgraders from pre-0.5 versions may still have ~2.5 GB of old SD-Turbo model weights cached in the browser's Cache API from the old in-process architecture. The plugin detects this once on load and shows a one-time notice; a new settings button deletes the cache in one click.

### Changed

- Generation history is preserved across the upgrade: existing entries are loaded with default values for the new fields (`negativePrompt: ""`, `cfg: 7`) rather than being discarded or breaking.
- Bundle size dropped from ~34 MB (including the bundled ONNX-runtime-web WASM runtime) to ~39.7 KB, since no inference runtime or model code ships with the plugin anymore.
- Confirmation dialogs now follow the shared UI convention (cancel on the left, standard button container).

### Removed

- SD-Turbo (ONNX/WebGPU) and FLUX.2 klein 4B (`mflux`) engines, the model catalog, and all associated settings (model download, `mflux` path, FLUX weights location).

### Fixed

- **Draw Things' model name is now detected.** Draw Things reports the active model under `model` in `/sdapi/v1/options`, while A1111, Forge and SD.Next use `sd_model_checkpoint`; only the latter was read. As a result the status hint stayed at "(chosen in server)" and — more importantly — every generated note got `model: unknown` in its frontmatter, the very field meant to make a recipe reproducible.

## [0.4.4] — 2026-07-23

### Changed
- **Settings sections no longer collapse.** They are all open now, separated by headings. This is a trade: collapsible sections and Obsidian's settings **search** (1.13+) are mutually exclusive, and search solves the underlying problem of a long page better — you no longer need to know which section holds a setting, you type its name. Your stored open/closed state is kept in the configuration and simply ignored. The collapsible groups in the history panel are unaffected.

## [0.4.3] — 2026-07-19

### Internal

- Popout-window-safe timers: `window.setTimeout`/`window.clearTimeout` throughout, and the `raceTimeout` helper moved into the obsidian layer (the core stays node-pure). Resolves the remaining `prefer-window-timers` review warnings.

## [0.4.2] — 2026-07-19

### Changed

- Renamed to **Local Image Generator** (title case) in the manifest, view title and docs.

### Internal

- Community-store review compliance: the manifest description no longer contains the word "Obsidian"; global `fetch`/`setTimeout`/`globalThis`/`document.createElement` were replaced with their popout-window-safe Obsidian equivalents where applicable (`activeWindow.fetch`, `createEl`, …); unnecessary type assertions removed.
- Added `eslint-plugin-obsidianmd` as a local lint gate (`npm run lint`) so store-review findings surface before submission instead of after.

## [0.4.1] — 2026-07-19

### Added

- First public release. Generate images locally inside Obsidian — no external server, no cloud, weights downloaded on explicit opt-in.
- **SD-Turbo** in-process via onnxruntime-web (WebGPU), bundled runtime, no code loaded at runtime.
- **FLUX.2 klein 4B** via a local `mflux` child process (user-installed), with selectable resolutions / aspect ratios and a cold-start hint in the status line.
- Model catalog driving the UI controls and engine dispatch — adding a model is a catalog entry, not a rewrite.
- Sidebar hub view with **Generate** and **History** tabs; history stores full recipes (prompt, seed, steps, model, size) with dedup and a Reroll button.
- Style presets (editable), seed control, prompt history.
- **Create as note** — result note with frontmatter (prompt/seed/steps/model/size) and an embedded image.
- Selectable output folder (with autocomplete) and selectable model storage location (`HF_HOME`).
- Robustness: per-file download progress that survives settings re-render, a distinct "loading model into GPU" status phase, a watchdog around session creation, and an `unhandledrejection` guard.
- Generate button gates on an unchanged recipe; Reroll stays independently active.
- Automatic DE/EN localization following Obsidian's UI language.
