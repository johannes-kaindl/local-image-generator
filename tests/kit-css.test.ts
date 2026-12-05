// Kit-CSS-Wächter (obsidian-kit MIGRATION § 0.51.0): jede gevendorte `*_CSS`-Konstante steht wortgleich in styles.css.
// Ausnahme mit Grund: SETTING_BODY_HOST_CSS (seit obsidian-kit 0.117.0) gibt dem Block-Wirt der Einstellungen Innenabstand und Trennlinie. Das wäre ein sichtbarer Umbau des Einstellungs-Tabs;
// der Umzug ins Kit (Welle 42) ändert die Oberfläche nicht. Die Angleichung ist eine Zeile in `scripts/build-styles.mjs`.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findVendoredCss, missingKitCss } from './vendor/kit/kit-css';

const VENDOR_DIR = 'src/vendor/kit-obsidian';
const AUSNAHMEN = ['SETTING_BODY_HOST_CSS'];

describe('Kit-CSS in styles.css', () => {
	it('der Wächter findet gevendorte Konstanten', () => {
		expect(findVendoredCss(VENDOR_DIR).length).toBeGreaterThan(0);
	});

	// Genau die benannte Ausnahme fehlt; fällt sie weg oder kommt eine neue Konstante dazu, wird der Test rot.
	it('jede gevendorte Konstante steht wortgleich in styles.css', () => {
		expect(missingKitCss(VENDOR_DIR, readFileSync('styles.css', 'utf8'))).toEqual(AUSNAHMEN);
	});

	it('styles.css enthält keine ${…}-Einsetzung', () => {
		expect(readFileSync('styles.css', 'utf8')).not.toContain('${');
	});
});
