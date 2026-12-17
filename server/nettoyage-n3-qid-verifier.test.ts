/**
 * Lot N3a, étape 1 : la vérification des QID candidats des fiches d'espèce
 * (deploy/nettoyage/n3-qid-verifier.mjs).
 *
 * Le réseau n'est pas appelé : les réponses réelles de Wikidata sont rejouées
 * (server/test-support/wikidata/n3-qid-reponses.json, refaites par
 * tools/enregistrer-reponses-wikidata-n3.ts). Sans base.
 *
 * En fin de fichier, le fichier versionné deploy/nettoyage/n3/n3-qid-verifies.tsv : une ligne
 * par clé de n3-qid-a-verifier.tsv, dans le même ordre ; un QID retenu seulement « ok », et
 * pris parmi les candidats de sa clé.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LIGNES_N3_QID, interrogerEnregistre } from "./test-support/wikidata/n3-qid";
// @ts-expect-error — module .mjs sans déclarations de types
import * as verificateur from "../deploy/nettoyage/n3-qid-verifier.mjs";

type Cle = { cle: string; binome: string; qid: string; verdict: string; detail: string; doublons: string[]; candidats: { qid: string; verdict: string; detail: string }[] };

async function verifierLesCas(): Promise<{ cles: Cle[]; comptes: Record<string, number> }> {
  const { interroger } = interrogerEnregistre();
  return verificateur.verifier(LIGNES_N3_QID, { interroger });
}
const parCle = (r: { cles: Cle[] }, cle: string) => r.cles.find(c => c.cle === cle) as Cle;

describe("lot N3a : la vérification des QID sur Wikidata (réponses rejouées)", () => {
  it("le binôme se compare sans casse, sans espaces en trop, sans signe ×", () => {
    expect(verificateur.normaliser("Rosa × damascena")).toBe(verificateur.normaliser("Rosa damascena"));
    expect(verificateur.normaliser("  citrus ×LIMON ")).toBe("citrus limon");
    expect(verificateur.normaliser("Cymbopogon martini")).not.toBe(verificateur.normaliser("Cymbopogon martinii"));
    expect(verificateur.candidats("Q27547, Q147096, Q165145")).toEqual(["Q27547", "Q147096", "Q165145"]);
  });

  it("aucune requête ne part sur le réseau : chaque requête faite est une requête enregistrée", async () => {
    const { interroger, demandees } = interrogerEnregistre();
    await verificateur.verifier(LIGNES_N3_QID, { interroger });
    expect(demandees.length).toBeGreaterThan(0);
    await expect(interroger("SELECT ?x WHERE { }")).rejects.toThrow(/non enregistrée/);
  });

  it("« ok » : P225 égal au binôme et l'élément est un taxon", async () => {
    const r = await verifierLesCas();
    expect(parCle(r, "X1")).toMatchObject({ qid: "Q5723577", verdict: "ok" });
    expect(parCle(r, "X1").detail).toContain("P225 « Chamaemelum nobile »");
    // Un hybride : P225 « Rosa × alba » pour le binôme « Rosa alba », nature « taxon hybride ».
    expect(parCle(r, "X6")).toMatchObject({ qid: "Q478530", verdict: "ok" });
    expect(parCle(r, "X6").detail).toContain("taxon hybride (Q136343650)");
    // Nature « espèce » (le rang écrit comme nature) : un taxon mal typé, retenu et signalé.
    expect(parCle(r, "X7")).toMatchObject({ qid: "Q155814", verdict: "ok" });
    expect(parCle(r, "X7").detail).toContain("le rang écrit comme nature");
  });

  it("« écart » : le détail dit le P225 trouvé ; un élément qui n'est pas un taxon est en écart ; aucun QID retenu", async () => {
    const r = await verifierLesCas();
    expect(parCle(r, "X2")).toMatchObject({ qid: "", verdict: "écart" });
    expect(parCle(r, "X2").detail).toContain("P225 « Cymbopogon martini » ≠ « Cymbopogon martinii »");
    expect(parCle(r, "X8")).toMatchObject({ qid: "", verdict: "écart" });
    expect(parCle(r, "X8").detail).toMatch(/aucun nom de taxon \(P225\) ; nature galaxie \(Q318\) : pas un taxon/);
  });

  it("« introuvable » : un élément qui n'existe pas ; un élément fusionné, redirection suivie et dite", async () => {
    const r = await verifierLesCas();
    expect(parCle(r, "X3")).toMatchObject({ qid: "", verdict: "introuvable" });
    expect(parCle(r, "X3").detail).toContain("Q38848577 n'existe pas sur Wikidata");
    expect(parCle(r, "X4")).toMatchObject({ qid: "", verdict: "introuvable" });
    expect(parCle(r, "X4").detail).toContain("Q12826071 a été fusionné dans Q500");
    expect(parCle(r, "X4").detail).toContain("P225 « Citrus × limon »");
    expect(parCle(r, "X4").detail).toContain("le taxon attendu, QID à corriger dans l'annexe");
  });

  it("plusieurs candidats : celui qui est « ok » est retenu, les autres sont dits ; aucun « ok » : aucun QID", async () => {
    const r = await verifierLesCas();
    const x5 = parCle(r, "X5");
    expect(x5).toMatchObject({ qid: "Q147096", verdict: "ok", doublons: [] });
    expect(x5.candidats.map(c => [c.qid, c.verdict])).toEqual([["Q27547", "écart"], ["Q147096", "ok"], ["Q165145", "écart"]]);
    expect(x5.detail).toMatch(/^Q147096 retenu : /);
    expect(x5.detail).toContain("Q27547 écart : P225 « Thalasseus sandvicensis »");
    const x9 = parCle(r, "X9");
    expect(x9).toMatchObject({ qid: "", verdict: "écart" });
    expect(x9.detail).toContain("Q165137 écart : P225 « Prunus avium »");
    expect(x9.detail).toContain("Q193178 écart : aucun nom de taxon");
    expect(r.comptes).toMatchObject({ cles: 9, ok: 4, "écart": 3, introuvable: 2 });
  });

  it("doublons Wikidata : deux candidats « ok », le plus petit numéro est retenu, l'autre listé", () => {
    const j = (qid: string, verdict: string) => ({ qid, verdict, detail: `${qid} lu` });
    const c = verificateur.jugerCle("X10", "Nomen duplex", [j("Q900", "ok"), j("Q12", "ok"), j("Q5", "écart")]);
    expect(c).toMatchObject({ qid: "Q12", verdict: "ok", doublons: ["Q900"] });
    expect(c.detail).toContain("doublons Wikidata, aussi « ok » : Q900");
    expect(c.detail).toContain("Q5 écart");
    expect(verificateur.jugerCle("X11", "Nomen", [j("Q7", "introuvable"), j("Q8", "introuvable")])).toMatchObject({ qid: "", verdict: "introuvable" });
  });

  it("le fichier écrit se relit ; la comparaison dit ce qui a changé sur Wikidata", async () => {
    const r = await verifierLesCas();
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "n3-qid-"));
    fs.writeFileSync(path.join(dossier, verificateur.FICHIER_VERIFIES), verificateur.enTsv(r));
    const relu = verificateur.lireVerifies(new URL(`file://${dossier}/`));
    expect(relu.get("X5")).toMatchObject({ qid: "Q147096", verdict: "ok" });
    expect(relu.get("X2")).toMatchObject({ qid: "", verdict: "écart" });
    expect(verificateur.comparer(r, relu)).toEqual([]);
    relu.set("X2", { qid: "Q2671107", verdict: "ok", detail: "", binome: "Cymbopogon martinii" });
    expect(verificateur.comparer(r, relu)).toEqual([expect.stringMatching(/^X2 : fichier « ok » Q2671107, Wikidata aujourd'hui « écart »/)]);
    expect(verificateur.decrire(r, { ecarts: [] })).toContain("Identique au fichier versionné");
    fs.rmSync(dossier, { recursive: true });
  });
});

describe("lot N3a : le fichier versionné n3-qid-verifies.tsv", () => {
  const aVerifier = verificateur.lireTsvN3("n3-qid-a-verifier.tsv") as Record<string, string>[];
  const verifies = verificateur.lireTsvN3("n3-qid-verifies.tsv") as Record<string, string>[];

  it("une ligne par clé à vérifier (155 : E19 à E155, puis E01 à E18), dans le même ordre, avec les colonnes du brief", () => {
    expect(aVerifier).toHaveLength(155);
    expect(verifies.map(v => v["clé"])).toEqual(aVerifier.map(a => a["clé"]));
    expect(verifies.map(v => v["binôme"])).toEqual(aVerifier.map(a => a["binôme attendu"]));
    expect(Object.keys(verifies[0])).toEqual(verificateur.COLONNES);
  });

  it("un QID retenu seulement pour « ok », et pris parmi les candidats de sa clé", () => {
    for (const [i, v] of verifies.entries()) {
      expect(["ok", "écart", "introuvable"]).toContain(v.verdict);
      if (v.verdict === "ok") expect(verificateur.candidats(aVerifier[i]["QID candidats"])).toContain(v["QID retenu"]);
      else expect(v["QID retenu"]).toBe("");
      expect(v["détail"]).not.toBe("");
    }
  });

  it("E68 (complément du 17.12, décision de Ted) : « Cymbopogon martini », la graphie de Wikidata et de POWO, « ok » avec Q2671107", () => {
    const e68 = verifies.find(v => v["clé"] === "E68");
    expect(e68).toMatchObject({ "binôme": "Cymbopogon martini", "QID retenu": "Q2671107", verdict: "ok" });
    const creation = verificateur.lireTsvN3("n3-creations.tsv").find((l: Record<string, string>) => l["clé"] === "E68");
    expect(creation["nom et nom latin"]).toBe("Cymbopogon martini");
  });
});
