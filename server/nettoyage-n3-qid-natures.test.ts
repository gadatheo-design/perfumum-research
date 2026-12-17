/**
 * Lot N3a, complément du 17.12 : ce que désigne un QID (deploy/nettoyage/n3-qid-natures.mjs).
 *
 * Pour chaque QID du fichier des cibles de LOTUS, Wikidata dit s'il existe (ou vers quoi il a été
 * fusionné), son libellé, son nom de taxon (P225), sa nature (P31), s'il est un taxon, son règne
 * (par P171), et donc s'il désigne une plante : un taxon du règne Plantae (ou Viridiplantae).
 * n3-qid lit le fichier versionné deploy/nettoyage/n3/n3-qid-natures.tsv, sans réseau.
 *
 * Le réseau n'est pas appelé : les réponses réelles de Wikidata sont rejouées
 * (server/test-support/wikidata/n3-qid-natures-reponses.json, refaites par
 * tools/enregistrer-reponses-wikidata-n3.ts). Sans base.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FICHIER_REPONSES_NATURES, QIDS_NATURES, interrogerEnregistre } from "./test-support/wikidata/n3-qid";
// @ts-expect-error — module .mjs sans déclarations de types
import * as natures from "../deploy/nettoyage/n3-qid-natures.mjs";

type Nature = { qid: string; existe: string; libelle: string; p225: string; nature: string; taxon: boolean; regne: string; plante: boolean };

async function lireLesCas(): Promise<Map<string, Nature>> {
  const { interroger } = interrogerEnregistre(FICHIER_REPONSES_NATURES);
  return natures.lireNatures(QIDS_NATURES.map(c => c.qid), { interroger });
}

describe("lot N3a, complément : ce que désigne un QID (réponses rejouées)", () => {
  it("aucune requête ne part sur le réseau", async () => {
    const { interroger, demandees } = interrogerEnregistre(FICHIER_REPONSES_NATURES);
    await natures.lireNatures(QIDS_NATURES.map(c => c.qid), { interroger });
    expect(demandees.length).toBeGreaterThan(0);
  });

  it("une plante : taxon du règne Plantae ; le merisier et le liquidambar", async () => {
    const n = await lireLesCas();
    expect(n.get("Q165137")).toMatchObject({ existe: "oui", p225: "Prunus avium", taxon: true, plante: true });
    expect(n.get("Q165137")!.regne).toMatch(/^(Plantae|Viridiplantae)$/);
    expect(n.get("Q469652")).toMatchObject({ p225: "Liquidambar styraciflua", plante: true });
  });

  it("pas une plante : un taxon animal, un élément qui n'est pas un taxon, un QID absent", async () => {
    const n = await lireLesCas();
    expect(n.get("Q27547")).toMatchObject({ taxon: true, regne: "Animalia", plante: false });
    expect(n.get("Q1394547")).toMatchObject({ existe: "oui", taxon: false, plante: false });
    expect(n.get("Q193178")).toMatchObject({ existe: "oui", taxon: false, plante: false });
    expect(n.get("Q193178")!.nature).toMatch(/parti politique/);
    expect(n.get("Q1077358")).toMatchObject({ existe: "non", taxon: false, plante: false });
  });

  it("un QID fusionné est jugé sur l'élément qui l'a absorbé", async () => {
    const n = await lireLesCas();
    expect(n.get("Q12826071")).toMatchObject({ existe: "fusionné dans Q500", plante: true });
  });

  it("le fichier TSV se relit tel quel", async () => {
    const n = await lireLesCas();
    const qids = QIDS_NATURES.map(c => c.qid);
    const relu = natures.depuisTsv(natures.enTsv(n, qids));
    for (const q of qids) expect(relu.get(q)).toEqual(n.get(q));
    expect(natures.comparer(n, qids, relu)).toEqual([]);
  });
});

describe("lot N3a, complément : le fichier versionné n3-qid-natures.tsv", () => {
  const versionne = natures.lireNaturesVersionnees() as Map<string, Nature>;
  const tete = readFileSync(path.resolve(process.cwd(), "deploy/nettoyage/n3/n3-qid-natures.tsv"), "utf8").split("\n")[0].split("\t");
  const cibles = readFileSync(path.resolve(process.cwd(), "deploy/nettoyage/n2/n2-lotus-cibles.tsv"), "utf8")
    .replace(/\r/g, "")
    .split("\n")
    .slice(1)
    .filter(l => l.trim())
    .map(l => l.split("\t")[0]);

  it("une ligne par QID du fichier des cibles de LOTUS, dans le même ordre", () => {
    expect(tete).toEqual(natures.COLONNES_NATURES);
    expect([...versionne.keys()]).toEqual(cibles);
  });

  it("ce qu'il dit des QID du complément", () => {
    expect(versionne.get("Q165137")).toMatchObject({ p225: "Prunus avium", plante: true });
    expect(versionne.get("Q165145")).toMatchObject({ p225: "Quercus robur", plante: true });
    expect(versionne.get("Q311117")).toMatchObject({ p225: "Senna", plante: true });
    for (const q of ["Q27547", "Q193178", "Q1394547", "Q2943256", "Q1177598", "Q1115847", "Q1370297", "Q158014"]) expect(versionne.get(q)?.plante, q).toBe(false);
    for (const q of ["Q92908068", "Q90461627", "Q1077358"]) expect(versionne.get(q), q).toMatchObject({ existe: "non", plante: false });
    expect(versionne.get("Q469652")).toMatchObject({ p225: "Liquidambar styraciflua", plante: true });
    expect(versionne.get("Q585844")).toMatchObject({ p225: "Piper auritum", plante: true });
  });
});
