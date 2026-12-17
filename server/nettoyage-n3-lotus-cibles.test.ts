/**
 * Lot N3a, étape 5 : le fichier des cibles de LOTUS (deploy/nettoyage/n2/n2-lotus-cibles.tsv)
 * suit la mise à jour de Ted (deploy/nettoyage/n3/n3-lotus-cibles-maj.tsv).
 *
 * - 137 lignes passent d'une cible vide à la clé de la fiche d'espèce créée au lot N3, avec la
 *   nouvelle règle ; les fiches lues et les couples attendus ne changent pas ;
 * - 3 lignes restent telles quelles (540022, 540033 : toujours sautées ; le labdanum : 690088) ;
 * - 218 lignes avant et après ; 7 cibles vides restent, chacune nommée.
 *
 * Aucune base : le test ne lit que les deux fichiers.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lireCiblesLotus } from "./litterature/lotusParTaxon";

type Ligne = Record<string, string>;

function lire(fichier: string): { entetes: string[]; lignes: Ligne[] } {
  const [tete, ...corps] = readFileSync(path.resolve(process.cwd(), fichier), "utf8").replace(/\r/g, "").split("\n").filter(l => l.trim());
  const entetes = tete.split("\t");
  return { entetes, lignes: corps.map(l => Object.fromEntries(l.split("\t").map((v, i) => [entetes[i], v.trim()]))) };
}

const CIBLES = lire("deploy/nettoyage/n2/n2-lotus-cibles.tsv");
const MAJ = lire("deploy/nettoyage/n3/n3-lotus-cibles-maj.tsv").lignes;
const CLES_N3 = new Set(lire("deploy/nettoyage/n3/n3-creations.tsv").lignes.map(l => l["clé"]));
const CLES_N2 = new Set(lire("deploy/nettoyage/n2/n2-creations.tsv").lignes.map(l => l["clé"]));
const parQid = new Map(CIBLES.lignes.map(l => [l.QID, l]));
const CLE = /^E\d{2,3}$/;

describe("lot N3a : n2-lotus-cibles.tsv suit n3-lotus-cibles-maj.tsv", () => {
  it("218 lignes, mêmes colonnes, un QID par ligne", () => {
    expect(CIBLES.entetes).toEqual(["QID", "fiche cible", "fiches lues", "règle", "couples nouveaux attendus"]);
    expect(CIBLES.lignes).toHaveLength(218);
    expect(parQid.size).toBe(218);
    expect(MAJ).toHaveLength(140);
  });

  it("137 lignes reçoivent la clé de l'espèce créée au lot N3 et la nouvelle règle ; fiches lues et couples inchangés", () => {
    const posees = MAJ.filter(m => CLE.test(m["nouvelle cible"]));
    expect(posees).toHaveLength(137);
    expect(new Set(posees.map(m => m["nouvelle cible"])).size).toBe(137);
    for (const m of posees) {
      const l = parQid.get(m.QID);
      expect(l, m.QID).toBeDefined();
      expect(CLES_N3.has(m["nouvelle cible"]), `${m.QID} : ${m["nouvelle cible"]} n'est pas une clé de n3-creations.tsv`).toBe(true);
      expect({ qid: m.QID, cible: l!["fiche cible"], regle: l!["règle"], lues: l!["fiches lues"], couples: l!["couples nouveaux attendus"] }).toEqual({
        qid: m.QID,
        cible: m["nouvelle cible"],
        regle: m["nouvelle règle"],
        lues: m["fiche lue (matière)"],
        couples: m["couples nouveaux attendus (copie du 14.12)"],
      });
    }
    // 573 couples attendus sur les lignes de la mise à jour : 541 vers les espèces du lot N3, 32 pour le labdanum.
    expect(posees.reduce((s, m) => s + Number(m["couples nouveaux attendus (copie du 14.12)"]), 0)).toBe(541);
  });

  it("les 3 lignes « inchangée » restent telles quelles", () => {
    const inchangees = MAJ.filter(m => m["nouvelle règle"] === "inchangée");
    expect(inchangees.map(m => m.QID).sort()).toEqual(["Q789800", "Q90461627", "Q92908068"]);
    for (const m of inchangees) {
      const l = parQid.get(m.QID)!;
      expect(l["fiche cible"], m.QID).toBe(m["cible actuelle"] === "(vide)" ? "" : m["cible actuelle"]);
      expect(l["fiches lues"]).toBe(m["fiche lue (matière)"]);
    }
    expect(parQid.get("Q789800")!["règle"]).toContain("Labdanum");
    expect(parQid.get("Q92908068")!["règle"]).toContain("540022");
  });

  it("sept cibles vides restent, chacune nommée ; toute clé du fichier vient d'une annexe", () => {
    const vides = CIBLES.lignes.filter(l => !l["fiche cible"]).map(l => l.QID).sort();
    expect(vides).toEqual(["Q1064573", "Q1267255", "Q15577996", "Q156537", "Q81214", "Q90461627", "Q92908068"]);
    for (const l of CIBLES.lignes) {
      const c = l["fiche cible"];
      if (CLE.test(c)) expect(CLES_N2.has(c) || CLES_N3.has(c), `${l.QID} : clé ${c} absente des annexes`).toBe(true);
      else if (c) expect(c, l.QID).toMatch(/^[1-9]\d*$/);
      // Une règle qui annonce l'espèce du lot N3 a sa clé.
      if (/créée au lot N3/.test(l["règle"])) expect(c, l.QID).toMatch(CLE);
    }
  });

  it("lu par le module LOTUS : Q500 va à E55, Q102165594 à E102 (trois chiffres), Q26811 à E44, Q789800 reste 690088", () => {
    const cibles = lireCiblesLotus();
    expect(cibles.size).toBe(218);
    expect(cibles.get("Q500")).toEqual({ cible: "E55", regle: "fiche d'espèce E55 (Citrus limon) créée au lot N3 ; la matière 30002 garde sa composition" });
    expect(cibles.get("Q102165594")?.cible).toBe("E102");
    expect(cibles.get("Q26811")).toEqual({ cible: "E44", regle: expect.stringContaining("Carum carvi") });
    expect(cibles.get("Q789800")?.cible).toBe("690088");
  });
});
