/**
 * Lot R4 : la convention « relation → échelle » (shared/echelles.ts) et les adresses étendues.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  avecEnonces,
  enoncesPublicsDeLaFiche,
  CE_QU_UNE_MARQUE_COMPTE,
  CONVENTION,
  ECARTEES,
  ECHELLES,
  HORS_CONVENTION_V1,
  TABLES_DE_LA_VUE,
  TABLES_HORS_VUE,
  nommeDansLeTexte,
} from "../shared/echelles";
import { EXEMPLE_DE_PORTRAIT } from "../shared/dessin/exemple";
import { etatInitial, lire } from "../shared/dessin/etat";
import { exporterJson } from "../shared/dessin/export";
import { dessinerPortrait } from "../shared/dessin/portrait";
import type { SpecPortrait } from "../shared/dessin/spec";
import type { LigneDEnonceDUnObjet } from "../shared/enonces";
import { adresseDe, libelleDuGroupe, type Sens } from "../shared/relations";

const RACINE = join(__dirname, "..");
const rangees = new Set(CONVENTION.flatMap(l => l.tables));
const doublons = (liste: readonly string[]) => liste.filter((x, i) => liste.indexOf(x) !== i);

describe("la convention relation → échelle", () => {
  it("TABLES_DE_LA_VUE est la liste des tables d'origine de la vue relations (dernière migration qui la définit)", () => {
    const sql = readFileSync(join(RACINE, "deploy/schema/migrations/2026-12-21-lot-n4d-raretes.sql"), "utf8");
    const vue = sql.slice(sql.indexOf("CREATE OR REPLACE"));
    const tables = new Set([...vue.matchAll(/'([a-z_]+)',\s*(?:CAST|CONCAT)\(/g)].map(m => m[1]));
    expect([...tables].sort()).toEqual([...TABLES_DE_LA_VUE].sort());
  });
  it("chaque table de la vue et chaque table hors vue est rangée dans une échelle ou écartée avec sa raison", () => {
    for (const t of [...TABLES_DE_LA_VUE, ...TABLES_HORS_VUE]) expect(rangees.has(t) || t in ECARTEES, t).toBe(true);
  });
  it("aucune origine deux fois : pas de doublon dans les listes, pas de table à la fois rangée et écartée, pas de clé de groupe deux fois", () => {
    expect(doublons(TABLES_DE_LA_VUE)).toEqual([]);
    expect(doublons(TABLES_HORS_VUE)).toEqual([]);
    expect(doublons(CONVENTION.map(l => l.cle))).toEqual([]);
    expect(Object.keys(ECARTEES).filter(t => rangees.has(t))).toEqual([]);
    expect(Object.keys(HORS_CONVENTION_V1).filter(t => rangees.has(t) || t in ECARTEES || TABLES_HORS_VUE.includes(t))).toEqual([]);
    for (const [t, raison] of Object.entries({ ...ECARTEES, ...HORS_CONVENTION_V1 })) expect(raison.length, t).toBeGreaterThan(10);
  });
  it("chaque table qui désigne une plante (carte des références) est rangée, écartée, ou hors de la version 1 avec sa raison", () => {
    const carte = JSON.parse(readFileSync(join(RACINE, "deploy/nettoyage/references.json"), "utf8")) as { references: Array<{ table: string; cible: string }> };
    const tables = [...new Set(carte.references.filter(r => r.cible === "plants").map(r => r.table))];
    expect(tables.length).toBeGreaterThan(20);
    expect(tables.filter(t => !rangees.has(t) && !(t in ECARTEES) && !(t in HORS_CONVENTION_V1)).sort()).toEqual([]);
  });
  it("les cinq échelles ont chacune au moins un groupe, dans l'ordre", () => {
    expect(ECHELLES).toEqual(["moléculaire", "matière", "objet", "corps", "espace"]);
    for (const e of ECHELLES) expect(CONVENTION.some(l => l.echelle === e), e).toBe(true);
    const ordre = CONVENTION.map(l => l.echelle).filter(e => (ECHELLES as readonly string[]).includes(e));
    expect(ordre).toEqual([...ordre].sort((a, b) => ECHELLES.indexOf(a as never) - ECHELLES.indexOf(b as never)));
  });
  it("un groupe tiré de la vue porte le libellé du lot R1", () => {
    for (const l of CONVENTION.filter(x => x.origine.startsWith("vue : ") && !x.cle.includes("article"))) {
      const [relation, sens, type] = l.cle.split(":");
      expect(libelleDuGroupe(relation, sens as Sens, type), l.cle).toBe(l.libelle);
    }
  });
  it("une couche calculée est D, éteinte par défaut, et dit sa règle", () => {
    const calculees = CONVENTION.filter(l => l.calculee);
    expect(calculees.map(l => l.cle)).toEqual(["recettes_nommant", "traditions_nommant"]);
    for (const l of calculees) {
      expect(l.sigle).toBe("D");
      expect(l.regle).toMatch(/Calculé, jamais enregistré/);
      expect(l.regle).toMatch(/éteinte par défaut/);
    }
  });
  it("chaque groupe de marques dit ce que la figure écrit quand il est vide", () => {
    for (const l of CONVENTION.filter(x => x.genre === "marques")) expect(l.absence, l.cle).toMatch(/^aucun/);
  });
  it("ce qu'une marque compte : jamais une teneur ni une solidité", () => {
    expect(CE_QU_UNE_MARQUE_COMPTE).toMatch(/jamais une teneur, ni une solidité/);
  });
});

describe("nommeDansLeTexte : le nom en mots entiers, sans casse ni accents", () => {
  it("trouve le nom ou le nom latin", () => {
    expect(nommeDansLeTexte("On brûle de la MYRRHE et de l'encens.", ["Myrrhe", null])).toBe("Myrrhe");
    expect(nommeDansLeTexte("Base de Boswellia  sacra et de cire.", ["Oliban", "Boswellia sacra"])).toBe("Boswellia sacra");
    expect(nommeDansLeTexte("une note de rose ancienne", ["Rose"])).toBe("Rose");
    expect(nommeDansLeTexte("une note de rosé", ["Rose"])).toBe("Rose");
  });
  it("ne trouve pas un nom pris dans un autre mot, ni un nom trop court", () => {
    expect(nommeDansLeTexte("une note de roseraie", ["Rose"])).toBeNull();
    expect(nommeDansLeTexte("du thé noir", ["Thé"])).toBe("Thé");
    expect(nommeDansLeTexte("un if", ["If"])).toBeNull();
    expect(nommeDansLeTexte(null, ["Rose"])).toBeNull();
  });
});

describe("adresseDe, étendu au lot R4", () => {
  it("les fiches du lot R1 n'ont pas changé", () => {
    expect(adresseDe("plante", 3)).toBe("/plantes/3");
    expect(adresseDe("molécule", 3)).toBe("/molecules/3");
    expect(adresseDe("article", 3)).toBe("/articles/3");
    expect(adresseDe("énoncé", 3)).toBe("/enonces/3"); // la page publique, depuis le lot S1
  });
  it("terroir, tradition par l'identifiant ; fil narratif, parcours, recette de cigarillo par leur slug ou leur code", () => {
    expect(adresseDe("terroir", 12)).toBe("/terroirs/12");
    expect(adresseDe("tradition", 7)).toBe("/traditions-olfactives/7");
    expect(adresseDe("fil narratif", "route-de-l-encens")).toBe("/fils-narratifs/route-de-l-encens");
    expect(adresseDe("parcours", "IMMORTELLES")).toBe("/parcours-olfactif/IMMORTELLES");
    expect(adresseDe("recette de cigarillo", "nuit d'ambre")).toBe("/recettes-cigarillos/nuit%20d'ambre");
    expect(adresseDe("parcours", "")).toBeNull();
  });
  it("chaque adresse mène à une route déclarée dans App.tsx", () => {
    const app = readFileSync(join(RACINE, "client/src/App.tsx"), "utf8");
    for (const route of ["/terroirs/:id", "/traditions-olfactives/:id", "/fils-narratifs/:slug", "/parcours-olfactif/:code", "/recettes-cigarillos/:slug", "/plantes/:id", "/parfums", "/articles/:id"])
      expect(app, route).toContain(`"${route}"`);
  });
});

describe("les énoncés dans le portrait (lot S1, mise à jour du 25.12)", () => {
  const ligne = (id: number, echelle: string | null, articles: Array<{ id: number; titre: string; annee: number | null }> = []) =>
    ({ id, cleCourte: `E${id}`, statut: "Canonique", echelle, articles }) as unknown as LigneDEnonceDUnObjet;
  const enonces = (s: SpecPortrait) => s.couronnes.flatMap(c => c.groupes.filter(g => g.cle.startsWith("enonces:")).flatMap(g => g.marques.map(m => [c.echelle, m.id])));

  it("un énoncé relié par un pont, sans aucun article, entre dans sa couronne, en trait N, le sigle du pont en détail", () => {
    const s = avecEnonces(EXEMPLE_DE_PORTRAIT, {
      articles: [],
      enonces: [
        { id: 7, cle: "essai-e7", statut: "Canonique", echelle: "Matière", sigle: "V" },
        { id: 8, cle: "essai-e8", statut: "Candidate", echelle: null, sigle: "P" },
      ],
    });
    expect(enonces(s)).toEqual([["matière", 7]]);
    const m = s.couronnes.flatMap(c => c.groupes).flatMap(g => g.marques).find(x => x.type === "énoncé")!;
    expect(m).toMatchObject({ sigle: "N", temoins: [] });
    expect(m.details).toContainEqual({ cle: "pont", libelle: "pont vers la fiche", valeur: "accepté (V)" });
    expect(s.lignes.filter(l => l.marque === m.cle)).toEqual([{ table: "enonces", ligne: "7", provenance: "N", marque: m.cle, groupe: "enonces:matière", temoin: null }]);
    expect(s.bord?.enonces).toEqual([{ id: 8, cle: "essai-e8", sigle: "P" }]);
    // Il garde son appui : aucun témoin ne peut le lui retirer.
    expect(lire(s, etatInitial(s)).couronnes.find(c => c.echelle === "matière")!.groupes.flatMap(g => g.marques).find(x => x.marque.cle === m.cle)!.appui).toBe(true);
  });

  it("les énoncés publics (enonces.parObjet) : la couronne de leur échelle, « au bord » sans échelle, leurs notices pour témoins", () => {
    const publics = enoncesPublicsDeLaFiche([ligne(1, "Moléculaire", [{ id: 990, titre: "Article d'essai", annee: 2020 }]), ligne(2, "Espace"), ligne(3, null)]);
    const s = avecEnonces(EXEMPLE_DE_PORTRAIT, publics, { publics: true });
    expect(enonces(s)).toEqual([["moléculaire", 1], ["espace", 2]]);
    expect(s.bord?.enonces).toEqual([{ id: 3, cle: "E3", sigle: "V" }]);
    expect(s.temoins.find(t => t.id === 990)).toMatchObject({ titre: "Article d'essai", annee: 2020, marques: 1 });
  });

  it("pour un visiteur, une couronne vide ne dit pas « aucun énoncé », mais « aucun énoncé public »", () => {
    const vide = { ...EXEMPLE_DE_PORTRAIT, couronnes: EXEMPLE_DE_PORTRAIT.couronnes.map(c => ({ ...c, lacune: { phrase: "aucun lien." } })) };
    expect(avecEnonces(vide, { articles: [] }, { publics: true }).couronnes[0].lacune!.phrase).toBe("aucun lien, aucun énoncé public à cette échelle.");
    expect(avecEnonces(vide, { articles: [] }).couronnes[0].lacune!.phrase).toBe("aucun lien, aucun énoncé à cette échelle.");
  });

  it("les exports portent les énoncés avec le sigle de leur pont, ceux « au bord » compris", () => {
    const s = avecEnonces(EXEMPLE_DE_PORTRAIT, enoncesPublicsDeLaFiche([ligne(1, "Matière"), ligne(3, null)]), { publics: true });
    const planche = dessinerPortrait(s, "planche");
    expect(planche).toContain("E1 — énoncé — ");
    expect(planche).toContain("pont accepté (V)");
    expect(planche).toMatch(/Au bord : 1 énoncé sans échelle renseignée : E3 \(pont V\)\./);
    const json = JSON.parse(exporterJson(s, etatInitial(s)));
    expect(json.spec.bord.enonces).toEqual([{ id: 3, cle: "E3", sigle: "V" }]);
    expect(JSON.stringify(json.spec.couronnes)).toContain("accepté (V)");
  });

  it("la convention publiée ne dit plus que les énoncés sont réservés", () => {
    const l = CONVENTION.find(x => x.cle === "enonces")!;
    expect(l.echelle).toBe("énoncés");
    expect(l.origine).toContain("enonces.parObjet");
    expect(l.regle).not.toMatch(/jamais pour un visiteur/i);
    expect(l.regle).toMatch(/pont accepté/);
  });
});
