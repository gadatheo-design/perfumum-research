/**
 * Lot N5a, partie A : la fenêtre de suppression montre la file de lecture à part, sous la liste,
 * comme les journaux ; elle n'empêche pas la suppression. Sans base : le composant est rendu en
 * HTML (le JSX de ce test se compile en `React.createElement`, d'où `globalThis.React`).
 */
import { beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { CitationsDUneFiche } from "../shared/nomsDesTables";

let CeQuiCiteLaFiche: typeof import("../client/src/components/CeQuiCiteLaFiche").CeQuiCiteLaFiche;
beforeAll(async () => {
  (globalThis as { React?: unknown }).React = React;
  ({ CeQuiCiteLaFiche } = await import("../client/src/components/CeQuiCiteLaFiche"));
});

const rendre = (c: CitationsDUneFiche) => renderToStaticMarkup(React.createElement(CeQuiCiteLaFiche, { nom: "molécule", citations: c }));
const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("lot N5a, A : la file de lecture dans la fenêtre de suppression", () => {
  it("seule la file : rien ne cite la fiche, la file est dite à part", () => {
    const html = rendre({ citations: [], journaux: [], file: 1, total: 0 });
    expect(html).toContain('data-citations="0"');
    expect(texte(html)).toContain("Rien ne cite cette molécule");
    expect(texte(html)).toContain("File de lecture : 1 ligne, retirée avec la fiche.");
  });

  it("au pluriel ; sous la liste d'une fiche citée, hors de la liste", () => {
    const html = rendre({ citations: [{ table: "plant_molecules", nom: "Composition des plantes", lignes: 2 }], journaux: [], file: 3, total: 2 });
    expect(texte(html)).toContain("File de lecture : 3 lignes, retirées avec la fiche.");
    const liste = /<ul[^>]*>(.*?)<\/ul>/s.exec(html)?.[1] ?? "";
    expect(liste).toContain("Composition des plantes");
    expect(liste).not.toMatch(/File de lecture/);
    expect(html.indexOf("File de lecture")).toBeGreaterThan(html.indexOf("</ul>"));
  });

  it("sans ligne de file : rien n'est dit", () => {
    expect(rendre({ citations: [], journaux: [], file: 0, total: 0 })).not.toContain("File de lecture");
  });
});
