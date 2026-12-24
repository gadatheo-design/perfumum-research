/**
 * Lot N4b, 2.4 : la présentation des liens de la section « Liens et provenance ».
 *
 * - un lien P (proposé) ou D (déduit) n'est jamais présenté comme établi : présenterSigle le dit,
 *   le composant des sigles le lit (bordure en tirets, « non établi » dans sa légende) ;
 * - chaque groupe a un libellé ; chaque objet lié qui a une fiche a son adresse, une route
 *   déclarée dans App.tsx (pas de redirection) ;
 * - les types d'objet que la route accepte.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PROVENANCES, presenterSigle } from "../shared/provenance";
import { TYPES_D_OBJET, adresseDe, cleDuGroupe, libelleDuGroupe } from "../shared/relations";

const RACINE = path.resolve(__dirname, "..");
const lire = (f: string) => readFileSync(path.join(RACINE, f), "utf8");

describe("présenterSigle", () => {
  it("un lien P ou D n'est jamais présenté comme établi ; les autres le sont", () => {
    for (const p of PROVENANCES) {
      const s = presenterSigle(p);
      expect(s.etabli, p).toBe(p !== "P" && p !== "D");
      if (!s.etabli) {
        expect(s.titre, p).toMatch(/non établi/);
        expect(s.statut, p).not.toMatch(/validé|établi/);
      } else {
        expect(s.titre, p).not.toMatch(/non établi/);
      }
    }
    expect(presenterSigle("P")).toMatchObject({ sigle: "P", statut: "proposé" });
    expect(presenterSigle("D")).toMatchObject({ sigle: "D", statut: "déduit" });
    // Une valeur inconnue se lit comme la valeur par défaut de la colonne (B).
    expect(presenterSigle("?").sigle).toBe("B");
  });

  it("le composant des sigles passe par présenterSigle", () => {
    const composant = lire("client/src/components/SigleProvenance.tsx");
    expect(composant).toMatch(/presenterSigle\(/);
    expect(composant).toMatch(/border-dashed/);
    const section = lire("client/src/components/LiensEtProvenance.tsx");
    expect(section).toMatch(/<SigleProvenance\b/);
    expect(section).toMatch(/<LegendeProvenance\b/);
  });
});

describe("groupes et adresses", () => {
  it("chaque groupe a son libellé, un libellé de repli sinon", () => {
    expect(libelleDuGroupe("contient", "sortant", "molécule")).toBe("Molécules qu'elle contient");
    expect(libelleDuGroupe("contient", "entrant", "plante")).toBe("Plantes qui la contiennent");
    expect(libelleDuGroupe("traite_de", "entrant", "article")).toBe("Articles qui en traitent");
    expect(libelleDuGroupe("variete_de", "entrant", "plante")).toBe("Ses variétés");
    expect(libelleDuGroupe("inconnue", "sortant", "plante")).toBe("inconnue (plante)");
    expect(cleDuGroupe("contient", "sortant", "molécule")).toBe("contient:sortant:molécule");
  });

  it("une adresse par type qui a une fiche, chacune une route de App.tsx", () => {
    const app = lire("client/src/App.tsx");
    for (const type of ["plante", "molécule", "recette", "matière", "tabac"]) {
      const adresse = adresseDe(type, 12);
      expect(adresse, type).toMatch(/\/12$/);
      expect(app, type).toContain(`path="${adresse!.replace(/12$/, ":id")}"`);
    }
    // Lot R1 : une fiche de la bibliographie a sa page, /articles/:id.
    expect(adresseDe("article", 1)).toBe("/articles/1");
    expect(app).toContain('path="/articles/:id"');
    // Lot S1 : un énoncé a sa page.
    expect(adresseDe("énoncé", 1)).toBe("/enonces/1");
    expect(app).toContain('path="/enonces/:id"');
    expect(adresseDe("document", 1)).toBeNull();
  });

  it("la route accepte les types des fiches, la plante d'abord", () => {
    expect([...TYPES_D_OBJET]).toEqual(["plante", "molécule", "recette", "matière", "tabac", "article"]);
  });
});
