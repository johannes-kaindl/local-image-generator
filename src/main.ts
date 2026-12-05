// Das Plugin ist nur die Hülle: Der ganze Code liegt als App in obsidian-kit (`src/apps/local-image-generator/`, hier unter
// `vendor/kit-app/`). Eigen bleibt, was der Build des Plugins misst: das Asset-Manifest der eingebauten Engine
// (`core/engine-manifest.generated.ts`, `npm run assets`), das der Einstieg bekommt.
import { Plugin } from "obsidian";
import { GENERATED_ASSETS, ORT_VERSION } from "./core/engine-manifest.generated";
import { mountLocalImageGenerator } from "./vendor/kit-app/local-image-generator";

export default class LocalImageGeneratorPlugin extends Plugin {
  async onload(): Promise<void> {
    await mountLocalImageGenerator(this, { ortVersion: ORT_VERSION, ...GENERATED_ASSETS });
  }
}
