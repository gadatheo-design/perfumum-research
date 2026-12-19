/**
 * Lot N3a, étape 5 : le fichier des cibles de LOTUS (deploy/nettoyage/n2/n2-lotus-cibles.tsv)
 * suit la mise à jour de Ted (deploy/nettoyage/n3/n3-lotus-cibles-maj.tsv).
 *
 * - 137 lignes passent d'une cible vide à la clé de la fiche d'espèce créée au lot N3, avec la
 *   nouvelle règle ; les fiches lues et les couples attendus ne changent pas ;
 * - 3 lignes restent telles quelles (540022, 540033 : toujours sautées ; le labdanum : 690088) ;
 * - 218 lignes avant et après ; 7 cibles vides restent, chacune nommée.
 *
 * Complément du 17.12 (des QID qui ne sont pas la plante) : quatre cibles sont vidées, chacune
 * avec sa raison — Q165137 (Prunus avium, porté par la rose de Damas), Q193178 (un parti
 * politique), Q165145 (Quercus robur, porté par la feuille d'oranger), Q311117 (Senna, porté par
 * le copal) ; chaque ligne de n3-cibles-fausses.tsv a une cible vide ; aucune fiche d'espèce E ne
 * reçoit un taxon de plante dont le P225 n'est pas son binôme (n3-qid-natures.tsv), sauf le
 * synonyme du vétiver, nommé.
 *
 * Lot N3b (D2, D3) : huit cibles de plus sont vidées, celles d'un QID qui n'est pas une plante
 * (vidé des fiches au lot N3a), et une ligne s'ajoute : Q578904, Rosa × damascena, vers E02. Le
 * fichier a 219 lignes et dix-neuf cibles vides.
 *
 * Aucune base : le test ne lit que des fichiers.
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

/** Complément du 17.12 : les cibles vidées parce que le QID n'est pas la plante de la fiche. */
const VIDEES_COMPLEMENT: Record<string, RegExp> = {
  Q165137: /^Q165137 est Prunus avium, porté à tort par la rose de Damas ; aucune cible$/,
  Q193178: /^Q193178 est un parti politique .*pas Rosa × damascena.* ; aucune cible$/,
  Q165145: /^Q165145 est Quercus robur, porté à tort par la feuille d'oranger 1860004 ; aucune cible$/,
  Q311117: /^Q311117 est Senna .*porté à tort par le copal 150009 ; aucune cible$/,
};

/** Lot N3b (D3) : les cibles vidées parce que le QID n'est pas une plante (vidé des fiches au lot N3a). */
const VIDEES_N3B: Record<string, RegExp> = {
  Q27547: /^Q27547 est la sterne caugek \(Thalasseus sandvicensis\), pas une plante .* ; aucune cible$/,
  Q2943256: /^Q2943256 est « Cave 3rd Generation » .*pas une plante .* ; aucune cible$/,
  Q1077358: /^Q1077358 n'existe pas sur Wikidata .* ; aucune cible$/,
  Q1394547: /^Q1394547 est le muscle lombrical, pas une plante .* ; aucune cible$/,
  Q1115847: /^Q1115847 est une galaxie, pas une plante .* ; aucune cible$/,
  Q1370297: /^Q1370297 est Screen Gems .*pas une plante .* ; aucune cible$/,
  Q158014: /^Q158014 est l'astéroïde \(921\) Jovita, pas une plante .* ; aucune cible$/,
  Q1177598: /^Q1177598 est le produit « myrrh oil » .*pas Commiphora myrrha .* ; aucune cible$/,
};

describe("lot N3a : n2-lotus-cibles.tsv suit n3-lotus-cibles-maj.tsv", () => {
  it("222 lignes (218, Q578904 du lot N3b, les trois genres du lot N3e), mêmes colonnes, un QID par ligne", () => {
    expect(CIBLES.entetes).toEqual(["QID", "fiche cible", "fiches lues", "règle", "couples nouveaux attendus"]);
    expect(CIBLES.lignes).toHaveLength(222);
    expect(parQid.size).toBe(222);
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
      // Complément du 17.12 : Q311117 (Senna) n'est pas le copal ; sa cible est vidée (cas suivants).
      // Lot N3b : Q1115847, Q1370297 et Q158014 ne sont pas des plantes ; leur cible est vidée.
      if (m.QID in VIDEES_COMPLEMENT || m.QID in VIDEES_N3B) continue;
      // Lot N3e : la règle de Q932729 dit la fusion de E151 dans E20 et le nom accepté (cas suivant).
      if (m.QID === "Q932729") continue;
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

  it("lot N3e : Q932729 va toujours à E20, renommée Vachellia farnesiana, E151 absorbée ; les trois genres ont leur QID", () => {
    expect(parQid.get("Q932729")).toMatchObject({ "fiche cible": "E20", "fiches lues": "570003", "couples nouveaux attendus": "0" });
    expect(parQid.get("Q932729")!["règle"]).toMatch(/renommée Vachellia farnesiana au lot N3e, E151 absorbée ; QID gardé par Ted .*Q23055981/);
    expect(["Q2367288", "Q134428", "Q2261600"].map(q => [q, parQid.get(q)?.["fiche cible"], parQid.get(q)?.["fiches lues"]])).toEqual([
      ["Q2367288", "E42", "3030025"],
      ["Q134428", "E61", "3030044"],
      ["Q2261600", "E124", "3030107"],
    ]);
    // Le QID de chaque genre est « ok » dans n3e-verifies.tsv, rang genre.
    const verifies = lire("deploy/nettoyage/n3/n3e-verifies.tsv").lignes;
    for (const q of ["Q2367288", "Q134428", "Q2261600"]) {
      expect(verifies.find(v => v["QID ou CID"] === q), q).toMatchObject({ verdict: "ok", preuve: expect.stringContaining("rang genre") });
    }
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

  it("dix-neuf cibles vides, chacune nommée ; toute clé du fichier vient d'une annexe", () => {
    const vides = CIBLES.lignes.filter(l => !l["fiche cible"]).map(l => l.QID).sort();
    // Sept cibles vides du lot N2, les quatre du complément du 17.12, les huit du lot N3b.
    expect(vides).toEqual(
      ["Q1064573", "Q1267255", "Q15577996", "Q156537", "Q165137", "Q165145", "Q193178", "Q311117", "Q81214", "Q90461627", "Q92908068", ...Object.keys(VIDEES_N3B)].sort()
    );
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
    expect(cibles.size).toBe(222);
    expect(cibles.get("Q500")).toEqual({ cible: "E55", regle: "fiche d'espèce E55 (Citrus limon) créée au lot N3 ; la matière 30002 garde sa composition" });
    expect(cibles.get("Q102165594")?.cible).toBe("E102");
    expect(cibles.get("Q26811")).toEqual({ cible: "E44", regle: expect.stringContaining("Carum carvi") });
    expect(cibles.get("Q789800")?.cible).toBe("690088");
  });
});

describe("lot N3a, complément du 17.12 : aucune cible pour un QID qui n'est pas la plante", () => {
  const NATURES = lire("deploy/nettoyage/n3/n3-qid-natures.tsv").lignes;
  const natureDe = new Map(NATURES.map(n => [n.QID, n]));
  const binomes = new Map(
    [...lire("deploy/nettoyage/n2/n2-creations.tsv").lignes, ...lire("deploy/nettoyage/n3/n3-creations.tsv").lignes].map(l => [l["clé"], l["nom et nom latin"]])
  );
  const norm = (s: string) => s.replace(/×/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

  it("les quatre cibles vidées : cible vide, raison dite, aucun couple attendu", () => {
    for (const [qid, regle] of Object.entries(VIDEES_COMPLEMENT)) {
      const l = parQid.get(qid)!;
      expect(l, qid).toBeDefined();
      expect(l["fiche cible"], qid).toBe("");
      expect(l["règle"], qid).toMatch(regle);
      expect(l["couples nouveaux attendus"], qid).toBe("0");
    }
    // Q193178 n'a pas de P225 : il ne désigne pas Rosa × damascena. E02 ne reçoit que Q578904, le
    // taxon Rosa × damascena, posé sur elle au lot N3b.
    expect(natureDe.get("Q193178")).toMatchObject({ P225: "", taxon: "non", plante: "non" });
    expect(CIBLES.lignes.filter(l => l["fiche cible"] === "E02").map(l => l.QID)).toEqual(["Q578904"]);
    const cibles = lireCiblesLotus();
    expect(cibles.get("Q165137")).toEqual({ cible: "", regle: "Q165137 est Prunus avium, porté à tort par la rose de Damas ; aucune cible" });
  });

  it("chaque ligne de n3-cibles-fausses.tsv a une cible vide : la seconde application ne repose rien", () => {
    const fausses = lire("deploy/nettoyage/n3/n3-cibles-fausses.tsv").lignes;
    expect(fausses.map(f => f.QID)).toEqual(["Q165137", "Q165145"]);
    for (const f of fausses) expect(parQid.get(f.QID)?.["fiche cible"], f.QID).toBe("");
  });

  it("540022 et 540033 gardent leur cible : Q469652 et Q585844, qu'elles recevront de leurs matières", () => {
    expect(parQid.get("Q469652")).toMatchObject({ "fiche cible": "540022", "règle": "seule fiche du taxon" });
    expect(parQid.get("Q585844")).toMatchObject({ "fiche cible": "540033", "règle": "seule fiche du taxon" });
    expect(natureDe.get("Q469652")).toMatchObject({ P225: "Liquidambar styraciflua", plante: "oui" });
    expect(natureDe.get("Q585844")).toMatchObject({ P225: "Piper auritum", plante: "oui" });
  });

  it("aucune fiche d'espèce E ne reçoit un taxon de plante dont le P225 n'est pas son binôme (sauf le synonyme du vétiver et les trois genres du lot N3e)", () => {
    // Lot N3e (décision de Ted, 19.12) : E42, E61 et E124 (« Bursera spp », « Copaifera sp »,
    // « Protium sp ») deviennent des fiches de genre et reçoivent le QID du genre, vérifié au rang
    // genre sur Wikidata (n3e-verifies.tsv). Seuls ces QID, sur ces fiches, sont admis.
    const genres = new Map(
      lire("deploy/nettoyage/n3/n3e-decisions.tsv").lignes.filter(l => l.action === "renommer genre").map(l => [l.QID, l["nom attendu"]])
    );
    const genresVerifies = new Set(
      lire("deploy/nettoyage/n3/n3e-verifies.tsv").lignes.filter(l => l.verdict === "ok" && / rang genre,/.test(l.preuve)).map(l => l["QID ou CID"])
    );
    const ecarts: string[] = [];
    const admisCommeGenre: string[] = [];
    for (const l of CIBLES.lignes) {
      const cle = l["fiche cible"];
      const n = natureDe.get(l.QID);
      if (!CLE.test(cle) || n?.plante !== "oui") continue;
      const b = norm(binomes.get(cle) ?? "");
      const noms = n.P225.split(" | ").map(norm);
      if (noms.some(p => p === b || p.startsWith(`${b} `))) continue;
      const genre = genres.get(l.QID);
      if (genre && genresVerifies.has(l.QID) && noms.includes(norm(genre)) && new RegExp(`^${norm(genre)} spp?\\.?$`).test(b)) {
        admisCommeGenre.push(`${l.QID} → ${cle}`);
        continue;
      }
      ecarts.push(`${l.QID} → ${cle} : P225 « ${n.P225} », binôme « ${binomes.get(cle)} »`);
    }
    // Vetiveria zizanioides est un synonyme de Chrysopogon zizanioides : la même plante.
    expect(ecarts).toEqual(["Q87591390 → E12 : P225 « Vetiveria zizanioides », binôme « Chrysopogon zizanioides »"]);
    expect(admisCommeGenre).toEqual(["Q2367288 → E42", "Q134428 → E61", "Q2261600 → E124"]);
  });
});

describe("lot N3b : les cibles d'un QID qui n'est pas une plante, et Rosa × damascena vers E02", () => {
  const natureDe = new Map(lire("deploy/nettoyage/n3/n3-qid-natures.tsv").lignes.map(n => [n.QID, n]));

  it("les huit cibles vidées : cible vide, raison dite, aucun couple attendu ; aucun ne désigne une plante", () => {
    for (const [qid, regle] of Object.entries(VIDEES_N3B)) {
      const l = parQid.get(qid);
      expect(l, qid).toBeDefined();
      expect(l!["fiche cible"], qid).toBe("");
      expect(l!["règle"], qid).toMatch(regle);
      expect(l!["couples nouveaux attendus"], qid).toBe("0");
      expect(natureDe.get(qid)?.plante, qid).toBe("non");
    }
    // La ligne de n3-restes.tsv de chacun dit « vider la cible ».
    const restes = lire("deploy/nettoyage/n3/n3-restes.tsv").lignes.filter(l => l.action === "vider la cible");
    expect(restes.map(l => l["fiche ou ligne"].replace(/^cibles /, "")).sort()).toEqual(Object.keys(VIDEES_N3B).sort());
  });

  it("Q578904 (P225 « Rosa × damascena ») vers E02 seulement, lu sur la fiche d'espèce 3000003", () => {
    expect(parQid.get("Q578904")).toEqual({
      QID: "Q578904",
      "fiche cible": "E02",
      "fiches lues": "3000003",
      "règle": "espèce E02 ; les deux matières de la rose ne portent plus de QID",
      "couples nouveaux attendus": "non lu",
    });
    expect(natureDe.get("Q578904")).toMatchObject({ P225: "Rosa × damascena", taxon: "oui", "règne": "Plantae", plante: "oui" });
    // Le même QID que n3-restes pose sur E02 (n3-restes-verifies.tsv).
    const e02 = lire("deploy/nettoyage/n3/n3-restes-verifies.tsv").lignes.find(l => l["fiche ou ligne"] === "plants 3000003 (E02)");
    expect(e02?.["valeur retenue"]).toBe("Q578904");
    expect(lireCiblesLotus().get("Q578904")).toEqual({ cible: "E02", regle: "espèce E02 ; les deux matières de la rose ne portent plus de QID" });
  });
});
