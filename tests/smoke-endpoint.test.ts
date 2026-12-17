// Der GUI-Smoke stellt Endpunkt und Modus nach einem frischen Setup selbst her (Welle 48; vorher Abbruch „Kein Server-Endpunkt“).
import { describe, expect, it } from "vitest";
import { MOCK_ENDPOINT, waehleEndpoint } from "../scripts/smoke-endpoint";

describe("waehleEndpoint", () => {
  it("nimmt ohne Flag und ohne Eintrag den Mock auf 7861 und richtet ihn ein", () => {
    expect(waehleEndpoint(undefined, "")).toEqual({ endpoint: "http://127.0.0.1:7861", einrichten: true });
    expect(waehleEndpoint(undefined, "  ")).toEqual({ endpoint: MOCK_ENDPOINT, einrichten: true });
  });
  it("lässt einen vorhandenen Eintrag ohne Flag stehen", () => {
    expect(waehleEndpoint(undefined, "http://127.0.0.1:7860")).toEqual({ endpoint: "http://127.0.0.1:7860", einrichten: false });
  });
  it("lässt das Flag gewinnen und richtet nur bei Abweichung ein", () => {
    expect(waehleEndpoint("http://127.0.0.1:7999", "http://127.0.0.1:7860")).toEqual({ endpoint: "http://127.0.0.1:7999", einrichten: true });
    expect(waehleEndpoint("http://127.0.0.1:7860", "http://127.0.0.1:7860")).toEqual({ endpoint: "http://127.0.0.1:7860", einrichten: false });
  });
  it("lehnt eine Adresse ohne Schema ab", () => {
    expect(() => waehleEndpoint("127.0.0.1:7861", "")).toThrow(/http/);
  });
});
