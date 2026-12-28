/**
 * Lot R1, partie 2 : la carte d'un énoncé (administration seulement). Les fonctions pures :
 * normalisation du sujet écrit, sigle d'un pont, adresse d'une cible, champs de la carte et
 * comparaison champ à champ. Le cas sur base est dans server/lot-r1-base.test.ts.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  adresseDeCible,
  CHAMPS_DE_LA_CARTE,
  comparerCartes,
  couperAffirmation,
  enCamel,
  normaliserSujet,
  siglePont,
  texteDuChamp,
  VOISINS_MAX,
} from "../shared/enonces";

describe("normaliserSujet", () => {
  it("minuscules, espaces réduits, bords retirés", () => {
    expect(normaliserSujet("  Plante 1   LOTR1 ")).toBe("plante 1 lotr1");
    expect(normaliserSujet("Plante\t1\nlotr1")).toBe("plante 1 lotr1");
    expect(normaliserSujet("Rose de Damas")).toBe(normaliserSujet("rose  DE damas"));
  });
  it("garde les accents et la ponctuation : rien d'autre ne change", () => {
    expect(normaliserSujet("Écorce, bois")).toBe("écorce, bois");
    expect(normaliserSujet("Ecorce, bois")).not.toBe(normaliserSujet("Écorce, bois"));
  });
  it("un sujet vide ne rejoint aucun autre", () => {
    expect(normaliserSujet(null)).toBe("");
    expect(normaliserSujet("   ")).toBe("");
  });
});

describe("siglePont : le statut d'un rapprochement", () => {
  it("Acceptée → V, Candidate → P, Rejetée → aucun sigle", () => {
    expect(siglePont("Acceptée")).toBe("V");
    expect(siglePont("Candidate")).toBe("P");
    expect(siglePont("Rejetée")).toBeNull();
    expect(siglePont("autre")).toBeNull();
  });
});

describe("adresseDeCible", () => {
  it("une plante, une molécule, une fiche de la bibliographie ont une adresse", () => {
    expect(adresseDeCible("Taxon", 12)).toBe("/plantes/12");
    expect(adresseDeCible("Molécule", 7)).toBe("/molecules/7");
    expect(adresseDeCible("Entrée", 3)).toBe("/articles/3");
  });
  it("un lieu-période, un terme, un contexte n'en ont pas ; ni une cible sans identifiant", () => {
    expect(adresseDeCible("Lieu-période", 4)).toBeNull();
    expect(adresseDeCible("Terme", 4)).toBeNull();
    expect(adresseDeCible("Contexte", 4)).toBeNull();
    expect(adresseDeCible("Taxon", null)).toBeNull();
  });
});

describe("les champs de la carte", () => {
  const migration = readFileSync("deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted.sql", "utf8");
  const table = migration.slice(migration.indexOf("CREATE TABLE IF NOT EXISTS `enonces`"));
  // Lot I1 : trois colonnes ajoutées par une migration à part.
  const ajoutees = readFileSync("deploy/schema/migrations/2026-12-28-lot-i1-import.sql", "utf8").matchAll(/^ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `([a-z_]+)`/gm);
  const colonnes = [...table.slice(0, table.indexOf(") ENGINE")).matchAll(/^\s+`([a-z_]+)`\s/gm), ...ajoutees].map(m => m[1]);

  it("enCamel : les noms des colonnes deviennent ceux de la carte", () => {
    expect(enCamel("entree_avant_transformation")).toBe("entreeAvantTransformation");
    expect(enCamel("cle")).toBe("cle");
  });

  it("chaque champ de la carte est une colonne d'enonces, dans l'ordre du brief", () => {
    for (const c of CHAMPS_DE_LA_CARTE) expect(colonnes.map(enCamel), c.champ).toContain(c.champ);
    expect(CHAMPS_DE_LA_CARTE.map(c => c.libelle)).toEqual([
      "Affirmation",
      "Sujet",
      "Prédicat",
      "Objet",
      "Nature du lien",
      "Portée",
      "Statut",
      "Niveau de preuve",
      "Confiance",
      "Référence vérifiée",
      "Date de vérification",
      "Justification",
      "Conditions",
      "Mécanisme",
      "Type de transformation",
      "Entrée avant",
      "Entrée après",
      "Produits et émissions",
      "Effet olfactif",
      "Échelle",
      "Réversibilité",
      "Processus central",
      "Étiquettes",
      "Méthode",
      "Sources (texte)",
      "Extrait",
    ]);
  });

  it("aucun champ de la carte n'est import_id", () => {
    expect(CHAMPS_DE_LA_CARTE.map(c => c.champ)).not.toContain("importId");
  });
});

describe("texteDuChamp", () => {
  it("une liste devient un texte, une valeur vide devient null", () => {
    expect(texteDuChamp(["a", "b"])).toBe("a, b");
    expect(texteDuChamp([])).toBeNull();
    expect(texteDuChamp("  ")).toBeNull();
    expect(texteDuChamp(null)).toBeNull();
    expect(texteDuChamp(3)).toBe("3");
  });
});

describe("couperAffirmation", () => {
  it("300 caractères au plus, avec « … »", () => {
    expect(couperAffirmation("court")).toBe("court");
    const long = couperAffirmation("x".repeat(400))!;
    expect(long.length).toBe(300);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("comparerCartes : champ à champ", () => {
  const a = { assertion: "A contient B", sujet: "A", statut: "Canonique", etiquettes: ["x", "y"], echelle: null, justification: "parce que" };
  const b = { assertion: "A contient B", sujet: "a", statut: "Candidate", etiquettes: ["x", "y"], echelle: "locale", justification: "parce que" };

  it("une ligne par champ de la carte, les lignes qui diffèrent portent « ≠ »", () => {
    const lignes = comparerCartes(a, b);
    expect(lignes.map(l => l.champ)).toEqual(CHAMPS_DE_LA_CARTE.map(c => c.champ));
    const par = Object.fromEntries(lignes.map(l => [l.champ, l]));
    expect(par.assertion).toMatchObject({ differe: false, signe: "=" });
    expect(par.sujet).toMatchObject({ a: "A", b: "a", differe: true, signe: "≠" });
    expect(par.statut).toMatchObject({ differe: true, signe: "≠" });
    expect(par.etiquettes).toMatchObject({ a: "x, y", b: "x, y", differe: false });
    expect(par.echelle).toMatchObject({ a: null, b: "locale", differe: true, signe: "≠" });
    // Deux champs vides de part et d'autre ne diffèrent pas.
    expect(par.mecanisme).toMatchObject({ a: null, b: null, differe: false });
  });

  it("au plus 20 voisins par sorte", () => {
    expect(VOISINS_MAX).toBe(20);
  });
});
