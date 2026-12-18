/**
 * Lot N3b : les lectures du réseau (deploy/nettoyage/n3b-verifier.mjs), sans base et sans réseau.
 *
 * Les réponses réelles de Wikidata, GBIF et PubChem sont rejouées (server/test-support/n3b/,
 * refaites par tools/enregistrer-reponses-n3b.ts). Le résultat rejoué doit être, ligne pour
 * ligne, le fichier versionné de deploy/nettoyage/n3/ que les scripts du lot lisent : un fichier
 * modifié à la main, ou une règle changée sans refaire les fichiers, fait échouer ce test.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { reseauEnregistre } from "./test-support/n3b/reseau";
// @ts-expect-error — module .mjs sans déclarations de types
import * as v from "../deploy/nettoyage/n3b-verifier.mjs";

type Ligne = string[];
const DOSSIER = "deploy/nettoyage/n3/";
const versionne = (partie: string): Record<string, string>[] => {
  const [tete, ...corps] = fs.readFileSync(`${DOSSIER}${v.PARTIES[partie].fichier}`, "utf8").replace(/\n$/, "").split("\n");
  const colonnes = tete.split("\t");
  return corps.map(l => Object.fromEntries(l.split("\t").map((x, i) => [colonnes[i], x])));
};
async function rejouer(partie: string): Promise<{ lignes: Ligne[]; demandes: string[] }> {
  const { reseau, demandes } = reseauEnregistre(partie);
  const lignes = (await v.verifier(partie, { reseau, annexes: v.lireAnnexes() })) as Ligne[];
  return { lignes, demandes };
}

describe("lot N3b : les règles du vérificateur", () => {
  it("un nom de taxon se compare sans casse, sans signe ×, sans marque de rang", () => {
    expect(v.normaliserNom("Rosa × damascena")).toBe(v.normaliserNom("rosa damascena"));
    expect(v.normaliserNom("Cymbopogon caesius subsp. Giganteus")).toBe(v.normaliserNom("Cymbopogon caesius giganteus"));
    expect(v.rangsAttendus("Cymbopogon caesius subsp. giganteus")).toEqual([v.RANG.sousEspece]);
    expect(v.rangsAttendus("Dracaena")).toEqual([v.RANG.genre]);
    expect(v.rangsAttendus("Rosa × damascena")).toEqual([v.RANG.espece, v.RANG.nothoespece]);
  });

  it("GBIF : une clé SYNONYM renvoie à sa clé acceptée ; deux clés acceptées, ou aucune, ne tranchent pas", () => {
    const lues = new Map<string, unknown>([
      ["10", { key: 10, canonicalName: "Planta inventa", rank: "SPECIES", taxonomicStatus: "SYNONYM", acceptedKey: 11 }],
      ["11", { key: 11, canonicalName: "Planta inventa", rank: "SPECIES", taxonomicStatus: "ACCEPTED" }],
      ["12", { key: 12, canonicalName: "Planta inventa", rank: "SPECIES", taxonomicStatus: "ACCEPTED" }],
      ["13", { key: 13, canonicalName: "Planta inventa", rank: "GENUS", taxonomicStatus: "ACCEPTED" }],
      ["14", { introuvable: true }],
    ]);
    const parSynonyme = v.jugerGbif(["10"], lues, "Planta inventa");
    expect(parSynonyme.retenue).toBe("11");
    expect(parSynonyme.preuve).toContain("SYNONYM → 11");
    expect(v.jugerGbif(["11", "12"], lues, "Planta inventa").retenue).toBe("");
    expect(v.jugerGbif(["13", "14"], lues, "Planta inventa").retenue).toBe("");
    expect(v.jugerGbif(["11", "13"], lues, "Planta inventa").retenue).toBe("11");
  });

  it("PubChem : la masse est arrondie pour la colonne entière, la masse exacte a six décimales", () => {
    const p = { CID: 8194, MolecularWeight: "184.32", ExactMass: "184.182715385", InChIKey: "HFOFYNMWYRXIBP-UHFFFAOYSA-N" };
    expect(v.valeurPubchem("molecularWeight", p)).toBe("184");
    expect(v.valeurPubchem("exact_mass", p)).toBe("184.182715");
    expect(v.valeurPubchem("pubchem_cid", p)).toBe("8194");
    expect(v.valeurPubchem("smiles", p)).toBe("");
  });

  it("chaque fiche de n3-corrections.tsv a sa question, et chaque ligne de n3-restes.tsv sa réponse", () => {
    const a = v.lireAnnexes();
    const fiches = new Set(v.QUESTIONS_CORRECTIONS.map((q: { fiche: string }) => q.fiche));
    for (const c of a.corrections) expect(fiches.has(c.fiche), c.fiche).toBe(true);
    const lignes = new Set(versionne("restes").map(l => l["fiche ou ligne"]));
    for (const r of a.restes) expect(lignes.has(r["fiche ou ligne"]), r["fiche ou ligne"]).toBe(true);
  });
});

describe("lot N3b : la partie « corrections » (B), réponses de Wikidata rejouées", () => {
  it("rejouée, elle est le fichier versionné n3-corrections-verifiees.tsv", async () => {
    const { lignes, demandes } = await rejouer("corrections");
    expect(demandes.length).toBeGreaterThan(0);
    expect(v.comparer("corrections", lignes, v.lireVersionne("corrections"))).toEqual([]);
  });

  it("Xylopia aethiopica a son QID ; Q156537 n'est ni Dracaena ni Gossypium : chacune reçoit le QID de son genre", () => {
    const l = versionne("corrections");
    const de = (fiche: string, champ: string) => l.find(x => x.fiche === fiche && x.champ === champ)!;
    expect(de("690128", "wikidata_qid")["valeur retenue"]).toBe("Q2717116");
    expect(de("690128", "latin_name")["valeur retenue"]).toBe("Xylopia aethiopica");
    expect(de("690128", "plant_molecules")["valeur retenue"]).toBe("E15");
    expect(de("660880", "wikidata_qid")["valeur retenue"]).toBe("Q158009");
    expect(de("660880", "wikidata_qid").preuve).toContain("règne Animalia");
    expect(de("1800014", "wikidata_qid")["valeur retenue"]).toBe("Q719312");
    for (const f of ["660880", "1800014"]) expect(de(f, "wikidata_qid").preuve).toMatch(/Q156537 .*pas un taxon/);
    expect(de("660091", "wikidata_qid").action).toBe("garder");
    expect(de("660091", "latin_name")["valeur retenue"]).toBe("Silphium perfoliatum");
  });
});

describe("lot N3b : la partie « restes » (D), réponses de Wikidata rejouées", () => {
  it("rejouée, elle est le fichier versionné n3-restes-verifies.tsv", async () => {
    const { lignes } = await rejouer("restes");
    expect(v.comparer("restes", lignes, v.lireVersionne("restes"))).toEqual([]);
  });

  it("Rosa × damascena a un élément de rang nothoespèce ; Q41572249 n'est pas un taxon ; Vachellia farnesiana est liée à Q932729", () => {
    const l = versionne("restes");
    const de = (cle: string) => l.find(x => x["fiche ou ligne"] === cle)!;
    expect(de("plants 3000003 (E02)")["valeur retenue"]).toBe("Q578904");
    expect(de("plants 3000003 (E02)").preuve).toContain("nothoespèce");
    expect(de("plants 330001 (Cannabis)")["valeur retenue"]).toBe("Q26726");
    expect(de("plants 330001 (Cannabis)").preuve).toMatch(/Q41572249 .*pas un taxon/);
    expect(de("plants E151")["valeur retenue"]).toBe("Q23055981");
    expect(de("plants E151").preuve).toContain("taxon synonym");
    expect(de("plants E42, E61, E124")["valeur retenue"]).toBe("E42 Q2367288 ; E61 Q134428 ; E124 Q2261600");
    // Les huit cibles : aucune n'est une plante, et aucune ne reçoit de valeur.
    const cibles = l.filter(x => x["fiche ou ligne"].startsWith("cibles "));
    expect(cibles).toHaveLength(8);
    for (const c of cibles) {
      expect(c["valeur retenue"]).toBe("");
      expect(c.preuve).toContain("pas une plante");
    }
  });
});
