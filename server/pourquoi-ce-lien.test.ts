/**
 * Lot R1, partie 1 : « Pourquoi ce lien ? », sans base.
 *
 * - la liste blanche des détails, table par table et public par public : un visiteur ne reçoit
 *   que les champs « pour tous », jamais rien d'une table réservée ; un texte est coupé à 300
 *   caractères ;
 * - l'ordre des lignes : le sigle le plus fort d'abord, puis la preuve la plus récente ;
 * - le regroupement par sigle du volet, et la légende des seuls sigles présents ;
 * - une fiche de la bibliographie a maintenant une adresse, /articles/<id>, et les liens d'un
 *   article vers les fiches dont il traite ont un libellé.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DETAILS_PAR_TABLE,
  POURQUOI_LIMITE_DEFAUT,
  POURQUOI_LIMITE_MAX,
  TABLES_DE_LA_VUE_RESERVEES,
  TEXTE_MAX,
  TYPES_DE_LA_VUE,
  champsDesDetails,
  grouperParSigle,
  ordonnerLignes,
  presenterDetails,
  siglesPresents,
} from "../shared/pourquoi";
import { TYPES_RESERVES, adresseDe, libelleDuGroupe } from "../shared/relations";

const RACINE = path.resolve(__dirname, "..");
const lire = (f: string) => readFileSync(path.join(RACINE, f), "utf8");

describe("la liste blanche des détails", () => {
  it("couvre chaque table d'origine de la vue relations, et rien d'autre", () => {
    const migration = lire("deploy/schema/migrations/2026-12-21-lot-n4d-raretes.sql");
    const vue = migration.slice(migration.indexOf("CREATE OR REPLACE VIEW `relations`"));
    const tables = [...new Set([...vue.matchAll(/NULL, NULL, '([a-z_]+)'|'article', t\.`bibliography_entry_id`, '([a-z_]+)'/g)].map(m => m[1] ?? m[2]))].sort();
    expect(tables.length).toBe(19);
    // Lot S1 : `enonces` n'est pas une table de liens ; sa liste blanche sert à l'énoncé d'un bout du lien.
    expect(Object.keys(DETAILS_PAR_TABLE).filter(t => t !== "enonces").sort()).toEqual(tables);
  });

  it("un visiteur ne reçoit que les champs « pour tous » ; l'administration, tous", () => {
    expect(champsDesDetails("plant_molecules", false)).toEqual(["percentage_min", "percentage_max", "percentage_typical", "percentage", "role", "is_signature", "source"]);
    expect(champsDesDetails("plant_molecules", true)).toContain("notes");
    expect(champsDesDetails("litterature_liens", false)).toEqual(["methode", "source", "relation", "reference_wikidata", "statut", "cree_le", "extrait"]);
    expect(champsDesDetails("litterature_liens", true)).toEqual(expect.arrayContaining(["motif", "detail", "lot_id", "cout_usd", "modifie_par"]));
    expect(champsDesDetails("plante_rattachements", false)).toEqual(["type"]);
    expect(champsDesDetails("plante_rattachements", true)).toEqual(["type", "raison", "origine", "cree_le"]);
    expect(champsDesDetails("bibliography_entity_links", false)).toEqual(["link_type", "relevance_score"]);
    expect(champsDesDetails("molecular_transformations", false)).toContain("source_reference");
    expect(champsDesDetails("raw_materials", true)).toEqual(["plant_part"]);
  });

  it("une table réservée ne donne rien à un visiteur", () => {
    expect([...TABLES_DE_LA_VUE_RESERVEES].sort()).toEqual(
      ["document_entree_liens", "enonce_document_liens", "enonce_entree_liens", "lieux_periodes", "rapprochements_proposes", "rarete_molecules"].sort()
    );
    for (const table of TABLES_DE_LA_VUE_RESERVEES) {
      expect(champsDesDetails(table, false), table).toEqual([]);
      expect(champsDesDetails(table, true).length, table).toBeGreaterThan(0);
    }
    expect(champsDesDetails("rapprochements_proposes", true)).toEqual(["champ", "methode", "indice", "statut", "confiance", "decide_le"]);
    expect(champsDesDetails("rarete_molecules", true)).toEqual(["marqueur_brut", "type", "commentaire", "a_regarder"]);
    expect(champsDesDetails("enonce_entree_liens", true)).toEqual(["cree_le", "import_id"]);
    expect(champsDesDetails("table_inconnue", true)).toEqual([]);
  });

  it("présente les détails d'une ligne : liste blanche, valeurs vides écartées, texte coupé à 300 caractères", () => {
    const long = "x".repeat(400);
    const ligne = { percentage: "1.20", role: "majeur", is_signature: 1, source: long, notes: "note interne", percentage_min: null, inconnu: "secret" };
    const visiteur = presenterDetails("plant_molecules", ligne, false);
    expect(visiteur.map(d => d.champ)).toEqual(["percentage", "role", "is_signature", "source"]);
    expect(visiteur.find(d => d.champ === "source")!.valeur).toHaveLength(TEXTE_MAX);
    expect(String(visiteur.find(d => d.champ === "source")!.valeur).endsWith("…")).toBe(true);
    expect(JSON.stringify(visiteur)).not.toMatch(/note interne|secret/);
    const admin = presenterDetails("plant_molecules", ligne, true);
    expect(admin.map(d => d.champ)).toContain("notes");
    expect(admin.map(d => d.champ)).not.toContain("inconnu");
    // Une date devient AAAA-MM-JJ ; une table réservée ne rend rien au visiteur.
    expect(presenterDetails("litterature_liens", { cree_le: new Date("2026-12-14T10:00:00Z") }, false)).toEqual([{ champ: "cree_le", valeur: "2026-12-14" }]);
    expect(presenterDetails("rapprochements_proposes", { champ: "taxon", methode: "nom contenu" }, false)).toEqual([]);
  });

  it("la référence d'une transformation est signalée « non vérifiée »", () => {
    const d = presenterDetails("molecular_transformations", { source_reference: "Un livre" }, false);
    expect(d).toEqual([{ champ: "source_reference", valeur: "Un livre", note: "référence non vérifiée" }]);
  });
});

describe("l'ordre et le regroupement des lignes", () => {
  const ligne = (sigle: string, annee: number | null, n: number) => ({ sigle, preuve: annee === null ? null : { annee }, origine: { table: "t", ligne: String(n) } });

  it("le sigle le plus fort d'abord, puis la preuve la plus récente, sans preuve en dernier", () => {
    const lignes = [ligne("B", null, 1), ligne("L", 2001, 2), ligne("V", null, 3), ligne("L", 2019, 4), ligne("L", null, 5), ligne("H", 2020, 6)];
    expect(ordonnerLignes(lignes).map(l => l.origine.ligne)).toEqual(["3", "4", "2", "5", "1", "6"]);
  });

  it("groupe par sigle, dans l'ordre des sigles ; la légende ne montre que les sigles présents", () => {
    const groupes = grouperParSigle([ligne("L", 2019, 1), ligne("B", null, 2), ligne("L", 2001, 3)]);
    expect(groupes.map(g => [g.sigle, g.lignes.length])).toEqual([["L", 2], ["B", 1]]);
    expect(siglesPresents([ligne("H", null, 1), ligne("V", null, 2), ligne("H", null, 3)])).toEqual(["V", "H"]);
  });

  it("50 lignes par défaut, 100 au plus", () => {
    expect(POURQUOI_LIMITE_DEFAUT).toBe(50);
    expect(POURQUOI_LIMITE_MAX).toBe(100);
  });

  it("la route accepte tous les types de la vue, réservés compris (refusés à un visiteur)", () => {
    for (const t of ["plante", "molécule", "recette", "matière", "tabac", "article", ...TYPES_RESERVES, "rareté"]) expect(TYPES_DE_LA_VUE).toContain(t);
  });
});

describe("la fiche d'un article a une adresse", () => {
  it("adresseDe('article', id) mène à /articles/<id>, une route de App.tsx", () => {
    expect(adresseDe("article", 1112686)).toBe("/articles/1112686");
    expect(lire("client/src/App.tsx")).toMatch(/path="\/articles\/:id"/);
    // Lot S1 : un énoncé a sa page.
    expect(adresseDe("énoncé", 1)).toBe("/enonces/1");
    expect(adresseDe("document", 1)).toBeNull();
  });

  it("les fiches dont un article traite ont leur libellé", () => {
    expect(libelleDuGroupe("traite_de", "sortant", "plante")).toBe("Plantes dont il traite");
    expect(libelleDuGroupe("traite_de", "sortant", "molécule")).toBe("Molécules dont il traite");
    expect(libelleDuGroupe("traite_de", "sortant", "recette")).toBe("Recettes dont il traite");
    expect(libelleDuGroupe("traite_de", "sortant", "matière")).toBe("Matières premières dont il traite");
  });
});
