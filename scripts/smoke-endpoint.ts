// Welchen Server-Endpunkt der GUI-Smoke misst, und ob er ihn selbst einträgt. Rein, ohne Obsidian.
//
// Warum: `npm run shots -- --setup` entfernt `data.json`; der Treiber brach danach mit „Kein Server-Endpunkt in den
// Plugin-Settings“ ab, und das Rezept brauchte einen Handschritt (Task „GUI-Smoke bricht nach frischem Setup ab“, Welle 47).
// Seit Welle 48 stellt der Treiber Endpunkt und Modus selbst her: `--endpoint <url>` gewinnt, ein vorhandener Eintrag bleibt,
// sonst gilt der Mock des Repos (`scripts/mock-a1111.mjs`, Port 7861).

/** Der Mock des Repos (`node scripts/mock-a1111.mjs`). */
export const MOCK_ENDPOINT = "http://127.0.0.1:7861";

export interface EndpointWahl {
  /** Der Endpunkt, gegen den gemessen wird. */
  endpoint: string;
  /** Muss der Treiber ihn in die Settings schreiben und den Server-Modus setzen? */
  einrichten: boolean;
}

/** `flag` ist der Wert von `--endpoint` (oder `undefined`), `vorhanden` der Endpunkt aus den Plugin-Settings. */
export function waehleEndpoint(flag: string | undefined, vorhanden: string): EndpointWahl {
  const gegeben = (flag ?? "").trim();
  if (gegeben !== "") {
    if (!/^https?:\/\/\S+$/.test(gegeben)) throw new Error(`--endpoint erwartet eine http(s)-Adresse, bekam ${JSON.stringify(gegeben)}`);
    return { endpoint: gegeben, einrichten: gegeben !== vorhanden.trim() };
  }
  const bestand = vorhanden.trim();
  return bestand === "" ? { endpoint: MOCK_ENDPOINT, einrichten: true } : { endpoint: bestand, einrichten: false };
}
