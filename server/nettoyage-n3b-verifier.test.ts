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

describe("lot N3b : la partie « identifiants » (A), réponses de Wikidata et de GBIF rejouées", () => {
  it("rejouée, elle est le fichier versionné n3-identifiants-verifies.tsv", async () => {
    const { lignes, demandes } = await rejouer("identifiants");
    expect(demandes.some(d => d.startsWith("gbif "))).toBe(true);
    expect(v.comparer("identifiants", lignes, v.lireVersionne("identifiants"))).toEqual([]);
  });

  it("chaque QID gardé est juste, sauf la rose de Damas (signalée) ; le benjoin reste ; le nom de Cajanus est corrigé", () => {
    const l = versionne("identifiants");
    const de = (fiche: string, champ: string) => l.find(x => x.fiche === fiche && x.champ === champ)!;
    for (const f of ["660856", "240002", "660847", "660765", "660094", "630012", "2100136"]) {
      expect(de(f, "wikidata_qid")["valeur retenue"], f).toBe(de(f, "wikidata_qid")["valeur gardée"]);
    }
    expect(de("480024", "wikidata_qid")["valeur retenue"]).toBe("");
    expect(de("480024", "wikidata_qid").preuve).toMatch(/Prunus avium.*parti politique.*paire signalée/);
    expect(de("660194", "wikidata_qid")).toMatchObject({ "valeur retenue": "Q2732635" });
    expect(de("660194", "gbif_id")).toMatchObject({ "valeur retenue": "5371679" });
    expect(de("660194", "wikidata_qid").preuve).toMatch(/^décision de Ted/);
    expect(de("2100136", "latin_name")["valeur retenue"]).toBe("Cajanus cajan");
    // GBIF : le babassu garde sa clé acceptée ; une clé identique dans la paire n'est pas réécrite.
    expect(de("660853", "gbif_id")["valeur retenue"]).toBe("2732877");
    expect(de("2100136", "gbif_id")).toMatchObject({ "valeur retenue": "" });
    expect(de("2100136", "gbif_id").preuve).toMatch(/SYNONYM → 7587087.*proposition 7587087, signalée/);
    expect(de("660765", "gbif_id")["valeur retenue"]).toBe("");
  });
});

describe("lot N3b : la partie « molecules » (C), réponses de PubChem rejouées", () => {
  it("rejouée, elle est le fichier versionné n3-molecules-verifiees.tsv", async () => {
    const { lignes } = await rejouer("molecules");
    expect(v.comparer("molecules", lignes, v.lireVersionne("molecules"))).toEqual([]);
  });

  it("trois structures corrigées, une juste, une à trancher, trois fiches vers les matières", () => {
    const l = versionne("molecules");
    const verdicts = new Map<string, Set<string>>();
    for (const x of l) verdicts.set(x["molécule"], new Set([...(verdicts.get(x["molécule"]) ?? []), x.verdict]));
    const un = (m: string) => [...verdicts.get(m)!];
    expect(un("1993320")).toEqual(["corriger"]);
    expect(un("120010")).toEqual(["corriger"]);
    expect(un("2054098")).toEqual(["corriger"]);
    expect(un("570024")).toEqual(["laisser"]);
    expect(un("1050026")).toEqual(["à trancher"]);
    for (const m of ["570071", "2293426", "2353321"]) expect(un(m), m).toEqual(["vers les matières"]);
    const cid = (m: string) => l.find(x => x["molécule"] === m && x.champ === "pubchem_cid")!["valeur PubChem"];
    expect([cid("1993320"), cid("120010"), cid("2054098")]).toEqual(["442911", "8194", "5315468"]);
    expect(l.find(x => x["molécule"] === "1050026")!.preuve).toMatch(/trans-alpha-Bisabolene.*epi-beta-Santalene/);
  });
});

describe("lot N3e : la partie « n3e », réponses de Wikidata et de PubChem rejouées", () => {
  it("rejouée, elle est le fichier versionné n3e-verifies.tsv", async () => {
    const { lignes } = await rejouer("n3e");
    expect(v.comparer("n3e", lignes, v.lireVersionne("n3e"))).toEqual([]);
  });

  it("les trois genres et le cannabis sont justes ; Q932729 porte le P225 « Acacia farnesiana » ; le CID 11106484 est l'épi-β-santalène", () => {
    const l = versionne("n3e");
    const qid = (q: string) => l.find(x => x["QID ou CID"] === q && x.champ === "wikidata_qid")!;
    for (const q of ["Q2367288", "Q134428", "Q2261600"]) expect(qid(q).preuve, q).toMatch(/rang genre, taxon, règne Plantae : juste/);
    expect(qid("Q26726").verdict).toBe("ok");
    expect(qid("Q932729")).toMatchObject({ verdict: "écart" });
    expect(qid("Q932729").preuve).toMatch(/P225 « Acacia farnesiana »/);
    const champ = (c: string) => l.find(x => x["QID ou CID"] === "CID 11106484" && x.champ === c)!;
    expect(champ("pubchem_cid").valeur).toBe("11106484");
    expect(champ("formula").valeur).toBe("C15H24");
    expect(champ("inchi_key").preuve).toMatch(/epi-beta-Santalene/);
    expect(champ("cas_number")).toMatchObject({ valeur: "", verdict: "vider" });
  });
});

describe("lot N3d : la partie « categories » (C4, C6), réponses de Wikidata rejouées", () => {
  it("rejouée, elle est le fichier versionné n3d-categories-verifiees.tsv", async () => {
    const { lignes } = await rejouer("categories");
    expect(v.comparer("categories", lignes, v.lireVersionne("categories"))).toEqual([]);
  });

  it("chaque fiche C4 et C6 de l'annexe a sa ligne ; un binôme n'est retenu que s'il répond seul, au rang espèce", () => {
    const annexe = v.lireAnnexes().categories as Record<string, string>[];
    const l = versionne("categories");
    const attendues = annexe.filter(c => c["problème"] === v.C4 || c["problème"] === v.C6).map(c => c.id);
    expect(l.map(x => x.fiche).sort()).toEqual([...attendues].sort());
    expect(attendues).toHaveLength(27);
    const de = (f: string) => l.find(x => x.fiche === f)!;
    expect(de("2070209")).toMatchObject({ "valeur retenue": "Cupressus funebris", verdict: "écrire" });
    expect(de("2160003")).toMatchObject({ "valeur retenue": "Panax quinquefolius", verdict: "écrire" });
    for (const f of ["10", "11", "12", "13", "750014"]) expect(de(f), f).toMatchObject({ "valeur retenue": "", verdict: "signaler" });
    for (const x of l.filter(y => y.verdict === "écrire" && y["catégorie"] === "C4")) expect(x.preuve, x.fiche).toMatch(/rang (espèce|nothoespèce), taxon, règne Plantae/);
    // C6 : ni libellé français ni anglais : à masquer.
    expect(de("2040069")).toMatchObject({ "catégorie": "C6", verdict: "masquer", "valeur retenue": "" });
    expect(de("2070206")).toMatchObject({ "catégorie": "C6", verdict: "masquer" });
  });

  it("la requête par nom français essaie aussi l'initiale en minuscule", () => {
    const r = v.requeteNomsFrancais(["Cyprès de Chine"]);
    expect(r).toContain('"Cyprès de Chine"@fr');
    expect(r).toContain('"cyprès de Chine"@fr');
    expect(r).toMatch(/wdt:P1843/);
  });
});
