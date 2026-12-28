/**
 * Lot N4f : l'annexe n4f (deploy/nettoyage/n4f/) et la vérification de ses QID. Sans base, sans
 * réseau : les cas de Wikidata sont ceux du lot N3a, rejoués.
 *
 * Les fichiers versionnés sont comparés entre eux (mêmes clés, mêmes binômes, un QID seulement
 * « ok ») ; aucun compte du brief n'est écrit ici.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LIGNES_N3_QID, interrogerEnregistre } from "./test-support/wikidata/n3-qid";
// @ts-expect-error — module .mjs sans déclarations de types
import { CLE_E, annexe, commandeDeCreation, lireOptionsN2, resoudre } from "../deploy/nettoyage/n2-commun.mjs";
// @ts-expect-error — module .mjs sans déclarations de types
import * as verificateur from "../deploy/nettoyage/n3-qid-verifier.mjs";
// @ts-expect-error — module .mjs sans déclarations de types
import { CLE_E_SQL } from "../deploy/nettoyage/nature-des-plantes.mjs";

type Ligne = Record<string, string>;

describe("lot N4f : l'annexe n4f", () => {
  const a = annexe("n4f");
  const creations = a.lire(a.creations) as Ligne[];
  const aVerifier = verificateur.lireTsvN3("n4f-qid-a-verifier.tsv", a.dossier) as Ligne[];
  const verifies = a.lire(a.qidVerifies) as Ligne[];

  it("se nomme par --annexe=n4f ; ses fichiers, son origine", () => {
    expect(lireOptionsN2(["--annexe=n4f"], ["--annexe"])).toMatchObject({ annexe: "n4f", inconnues: [] });
    expect(a).toMatchObject({ creations: "n4f-creations.tsv", rattachements: "n4f-rattachements.tsv", qidVerifies: "n4f-qid-verifies.tsv", origine: "nettoyage-N4f" });
  });

  it("aucun rattachement : le fichier n'a que son en-tête, celui du lot N3", () => {
    expect(a.lire(a.rattachements)).toEqual([]);
    const tete = (dossier: URL, nom: string) => fs.readFileSync(new URL(nom, dossier), "utf8").split("\n")[0];
    expect(tete(a.dossier, a.rattachements)).toBe(tete(annexe("n3").dossier, annexe("n3").rattachements));
  });

  it("des clés E, comme aux lots N2 et N3 (la règle de la nature les lit), sans doublon ni clé déjà prise", () => {
    const cles = creations.map(l => l["clé"]);
    expect(cles.length).toBeGreaterThan(0);
    expect(new Set(cles).size).toBe(cles.length);
    const prises = new Set(["n2", "n3"].flatMap(n => (annexe(n).lire(annexe(n).creations) as Ligne[]).map(l => l["clé"])));
    for (const cle of cles) {
      expect(cle).toMatch(CLE_E);
      expect(cle).toMatch(new RegExp(CLE_E_SQL));
      expect(prises.has(cle)).toBe(false);
    }
  });

  it("chaque ligne dit son binôme, sa famille et d'où vient chacun ; autant d'articles, de DOI et de lieux", () => {
    for (const l of creations) {
      expect(l["nom et nom latin"]).toMatch(/^[A-Z][a-z]+ [a-z-]+$/);
      expect(l.famille).toMatch(/aceae$/);
      expect(l["nom écrit par la source"]).not.toBe("");
      expect(l["famille d'après"]).not.toBe("");
      const n = l["source (DOI)"].split(" ; ").length;
      for (const doi of l["source (DOI)"].split(" ; ")) expect(doi).toMatch(/^10\.\d{4,}\/\S+$/);
      expect(l["source (article)"].split(" ; ")).toHaveLength(n);
      expect(l["lieu dans la source"].split(" ; ")).toHaveLength(n);
    }
  });

  it("les QID vérifiés : mêmes clés et mêmes binômes que les créations ; un QID seulement « ok », pris parmi les candidats", () => {
    const paires = (lignes: Ligne[], nom: string) => lignes.map(l => [l["clé"], l[nom]]);
    expect(paires(aVerifier, "binôme attendu")).toEqual(paires(creations, "nom et nom latin"));
    expect(paires(verifies, "binôme")).toEqual(paires(creations, "nom et nom latin"));
    for (const [i, v] of verifies.entries()) {
      if (v.verdict === "ok") expect(verificateur.candidats(aVerifier[i]["QID candidats"])).toContain(v["QID retenu"]);
      else expect(v["QID retenu"]).toBe("");
    }
  });

  it("la note d'une fiche dit le lot, la date, le nom écrit, chaque article avec son DOI et son lieu, la famille", () => {
    const note = a.noteDe({
      "nom écrit par la source": "Fictus primus Inv.",
      "source (article)": "Untel, 2001 ; Unetelle, 2002",
      "source (DOI)": "10.9999/un ; 10.9999/deux",
      "lieu dans la source": "§ 1 ; Table 2",
      "famille d'après": "Table 2",
    });
    expect(note).toBe(
      "Fiche d'espèce créée par le nettoyage (lot N4f, 27.12.2026).\n" +
        "Nom écrit par la source : « Fictus primus Inv. » (Untel, 2001, DOI 10.9999/un, § 1 ; Unetelle, 2002, DOI 10.9999/deux, Table 2).\n" +
        "Famille d'après : Table 2."
    );
  });

  it("une clé absente de nettoyage_cles : la commande à lancer est celle de son lot", async () => {
    expect(commandeDeCreation("E18")).toBe("n2-creations");
    expect(commandeDeCreation("E155")).toBe("n2-creations --annexe=n3");
    expect(commandeDeCreation(creations[0]["clé"])).toBe("n2-creations --annexe=n4f");
    const vide = { query: async () => [[]] };
    expect((await resoudre(vide, creations[0]["clé"])).motif).toContain("--annexe=n4f");
  });
});

describe("lot N4f : n3-qid-verifier.mjs lit l'annexe demandée", () => {
  it("--annexe=n4f ; sans option, l'annexe n3 ; une annexe inconnue est refusée", () => {
    expect(verificateur.lireOptions([])).toMatchObject({ annexe: "n3", ecrire: false, inconnues: [] });
    expect(verificateur.lireOptions(["--annexe=n4f", "--ecrire"])).toMatchObject({ annexe: "n4f", ecrire: true, inconnues: [] });
    expect(verificateur.lireOptions(["--annexe=n2"]).inconnues).toEqual(["--annexe=n2"]);
    expect(verificateur.ANNEXES_QID.n4f).toMatchObject({ aVerifier: "n4f-qid-a-verifier.tsv", verifies: "n4f-qid-verifies.tsv" });
  });

  it("le fichier écrit sous le nom de l'annexe se relit ; le journal nomme ses fichiers", async () => {
    const { interroger } = interrogerEnregistre();
    const r = await verificateur.verifier(LIGNES_N3_QID, { interroger });
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "n4f-qid-"));
    fs.writeFileSync(path.join(dossier, "n4f-qid-verifies.tsv"), verificateur.enTsv(r));
    const relu = verificateur.lireVerifies(new URL(`file://${dossier}/`), "n4f-qid-verifies.tsv");
    expect(relu.get("X1")).toMatchObject({ qid: "Q5723577", verdict: "ok" });
    expect(relu.get("X2")).toMatchObject({ qid: "", verdict: "écart" });
    const texte = verificateur.decrire(r, { ecrit: true, annexe: "n4f" });
    expect(texte).toContain("n4f-qid-a-verifier.tsv");
    expect(texte).toContain("Écrit : deploy/nettoyage/n4f/n4f-qid-verifies.tsv.");
    fs.rmSync(dossier, { recursive: true });
  });
});
