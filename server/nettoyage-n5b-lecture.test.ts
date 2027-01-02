/**
 * Lot N5b-1 : deploy/nettoyage/n5b-pubchem-lecture.mjs, sans base et sans réseau. PubChem est
 * rejoué par server/test-support/n5b/reponses.json ; une demande absente du fichier fait échouer
 * le test. L'horloge est fausse : les pauses avancent le temps sans attendre.
 *
 * Formules comparées élément par élément ; cinq demandes par seconde au plus ; un échec, puis une
 * reprise ; réponse vide ; adresse bloquée par PubChem ; un avis par fiche ; la sortie ; la ligne de
 * commande refuse toute écriture.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FICHES_IDENTITES, FICHES_NOMS_QID } from "./test-support/n5b/fiches";
import { OCCUPE, horloge, serviceEnregistre } from "./test-support/n5b/service";
// @ts-expect-error — module .mjs sans déclarations de types
import { comparerFormules, elementsDeLaFormule } from "../deploy/nettoyage/formule-chimique.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as lecture from "../deploy/nettoyage/n5b-pubchem-lecture.mjs";

const RACINE = path.join(__dirname, "..");
const SCRIPT = path.join(RACINE, "deploy/nettoyage/n5b-pubchem-lecture.mjs");
const ID = 9_861_000;
const P_NOM = "Title,MolecularFormula,InChIKey";

const fichesIdentites = () =>
  FICHES_IDENTITES.map(f => ({
    id: ID + f.decalage,
    name: f.name,
    name_en: f.name_en,
    chemicalFormula: f.chemicalFormula,
    formula: f.formula,
    pubchem_cid: f.pubchem_cid,
    cas_number: f.cas_number,
    inchi_key: f.inchi_key,
    motif: f.motif,
  }));

const fichesNomsQid = () =>
  FICHES_NOMS_QID.filter(f => f.accord !== null).map(f => ({ id: ID + f.decalage, name: f.name, inchi_key: f.inchi_key, pubchem_cid: f.pubchem_cid }));

function pubchemRejoue(avant?: Parameters<typeof serviceEnregistre>[0]["avant"]) {
  const h = horloge();
  const service = serviceEnregistre({ maintenant: h.maintenant, avant });
  const pubchem = lecture.creerPubchem({ fetch: service.fetch, attendre: h.attendre, maintenant: h.maintenant });
  return { h, service, pubchem };
}

const sortie = () => {
  const lignes: string[] = [];
  return { lignes, ecrire: (l: string) => lignes.push(l) };
};

describe("formules comparées élément par élément", () => {
  it("indices en exposant bas, ordre des éléments, élément à deux lettres", () => {
    expect(comparerFormules("C10H16O", "C₁₀H₁₆O")).toBe("même");
    expect(comparerFormules("C10H16O", "OC10H16")).toBe("même");
    expect(comparerFormules("H16C10O", "C10 H16 O")).toBe("même");
    expect(comparerFormules("NaCl", "ClNa")).toBe("même");
    expect(comparerFormules("C10H15NO.ClH", "C10H16ClNO")).toBe("même");
    expect(comparerFormules("(CH3)2S", "C2H6S")).toBe("même");
    // Deux lettres : Co (cobalt) n'est pas C et O ; Cl n'est pas C et l.
    expect(comparerFormules("CO", "Co")).toBe("différente");
    expect(comparerFormules("C2H6O", "C2H6O2")).toBe("différente");
    expect(comparerFormules("C10H16O", "C10H18O")).toBe("différente");
    expect(elementsDeLaFormule("C₁₂H₂₄O")).toEqual({ elements: { C: 12, H: 24, O: 1 }, charge: 0 });
    expect(elementsDeLaFormule("CH3Cl")).toEqual({ elements: { C: 1, H: 3, Cl: 1 }, charge: 0 });
  });

  it("la charge se compare à part : même composition, charge différente", () => {
    expect(elementsDeLaFormule("C15H11O6+")).toEqual({ elements: { C: 15, H: 11, O: 6 }, charge: 1 });
    expect(elementsDeLaFormule("C2H8N2+2")).toEqual({ elements: { C: 2, H: 8, N: 2 }, charge: 2 });
    expect(comparerFormules("C15H11O6+", "C₁₅H₁₁O₆⁺")).toBe("même");
    expect(comparerFormules("C15H11O6+", "C15H11O6")).toBe("charge");
  });

  it("un texte qui n'est pas une formule est illisible, jamais égal", () => {
    for (const t of ["", null, "Mixture", "C10H16O?", "Xx2", "C10(H16"]) expect(elementsDeLaFormule(t)).toBeNull();
    expect(comparerFormules("Mixture", "Mixture")).toBe("illisible");
    expect(comparerFormules(null, "C10H16O")).toBe("illisible");
  });
});

describe("l'annexe des identités", () => {
  it("158 molécules, une fois chacune, et les quatre motifs de la demande", () => {
    const texte = fs.readFileSync(path.join(RACINE, "deploy/nettoyage/n5b/n5b-identites.tsv"), "utf8");
    const [tete, ...corps] = texte.trimEnd().split("\n");
    expect(tete).toBe("molecule\tmotif");
    expect(corps).toHaveLength(158);
    const ids = corps.map(l => l.split("\t")[0]);
    expect(new Set(ids).size).toBe(158);
    expect(ids.every(i => /^\d+$/.test(i))).toBe(true);
    const motifs = new Set(corps.flatMap(l => l.split("\t")[1].split(" ; ")));
    expect([...motifs].sort()).toEqual(["CAS en conflit", "formule ou CID partagé", "lot des 17-18 mars", "nom en double"]);
    expect(lecture.lireLAnnexe().map((l: { molecule: number }) => l.molecule)).toEqual(ids.map(Number));
  });
});

describe("le service : cinq demandes par seconde, une reprise", () => {
  it("deux demandes sont espacées de 200 ms au moins", async () => {
    const { service, pubchem } = pubchemRejoue();
    await pubchem.parCid(61031);
    await pubchem.parNom("110-41-8");
    await pubchem.parInchikey("LHGVFZTZFXWLCP-UHFFFAOYSA-N");
    const a = service.demandes.map(d => d.a);
    expect(a).toHaveLength(3);
    for (let i = 1; i < a.length; i++) expect(a[i] - a[i - 1]).toBeGreaterThanOrEqual(200);
  });

  it("une lecture rend l'identifiant, le titre, la formule, l'InChIKey et la masse", async () => {
    const { pubchem } = pubchemRejoue();
    expect(await pubchem.parCid(61031)).toEqual({
      etat: "lu",
      lignes: [{ CID: 61031, Title: "2-Methylundecanal", MolecularFormula: "C12H24O", InChIKey: "NFAVNWJJYQAGNB-UHFFFAOYSA-N", MonoisotopicMass: "184.182715385" }],
    });
    expect(await pubchem.parInchikey("LHGVFZTZFXWLCP-UHFFFAOYSA-N")).toEqual({
      etat: "lu",
      lignes: [{ CID: 460, Title: "Guaiacol", IUPACName: "2-methoxyphenol" }],
    });
  });

  it("un échec, puis la reprise : lu, après une pause", async () => {
    const cle = `GET compound/name/110-41-8/property/${P_NOM}/JSON`;
    const { service, pubchem } = pubchemRejoue({ [cle]: [OCCUPE()] });
    const r = await pubchem.parNom("110-41-8");
    expect(r.etat).toBe("lu");
    expect(r.lignes[0].CID).toBe(61031);
    const faites = service.demandes.filter(d => d.cle === cle);
    expect(faites).toHaveLength(2);
    expect(faites[1].a - faites[0].a).toBeGreaterThanOrEqual(2000);
  });

  it("une panne du réseau, puis la reprise : lu", async () => {
    const cle = "GET compound/cid/61031/property/Title,MolecularFormula,InChIKey,MonoisotopicMass/JSON";
    const { pubchem } = pubchemRejoue({ [cle]: ["réseau"] });
    expect((await pubchem.parCid(61031)).etat).toBe("lu");
  });

  it("deux échecs : sans réponse, et la lecture continue", async () => {
    const cle = `GET compound/name/110-41-8/property/${P_NOM}/JSON`;
    const { service, pubchem } = pubchemRejoue({ [cle]: [OCCUPE(), OCCUPE()] });
    const r = await pubchem.parNom("110-41-8");
    expect(r.etat).toBe("sans réponse");
    expect(r.message).toMatch(/503/);
    expect(service.demandes.filter(d => d.cle === cle)).toHaveLength(2);
    expect((await pubchem.parCid(61031)).etat).toBe("lu");
  });

  it("réponse vide : un corps vide est un échec ; une table vide, aucun résultat", async () => {
    const cle = `GET compound/name/110-41-8/property/${P_NOM}/JSON`;
    const vide = { statut: 200, corps: "" };
    expect((await pubchemRejoue({ [cle]: [vide, vide] }).pubchem.parNom("110-41-8")).etat).toBe("sans réponse");
    expect((await pubchemRejoue({ [cle]: [vide] }).pubchem.parNom("110-41-8")).etat).toBe("lu");
    const table = { statut: 200, corps: JSON.stringify({ PropertyTable: { Properties: [] } }) };
    expect(await pubchemRejoue({ [cle]: [table] }).pubchem.parNom("110-41-8")).toEqual({ etat: "aucun" });
  });

  it("404 : aucun résultat, sans reprise ; 400 : refusé, sans reprise", async () => {
    const { service, pubchem } = pubchemRejoue();
    expect(await pubchem.parNom("0000-00-0")).toEqual({ etat: "aucun" });
    expect(service.demandes).toHaveLength(1);
    const cle = `GET compound/name/x/property/${P_NOM}/JSON`;
    const refus = { statut: 400, corps: JSON.stringify({ Fault: { Code: "PUGREST.BadRequest", Message: "Unable to parse" } }) };
    const p2 = pubchemRejoue({ [cle]: [refus] });
    expect(await p2.pubchem.parNom("x")).toEqual({ etat: "refusé", message: "PUGREST.BadRequest : Unable to parse" });
    expect(p2.service.demandes).toHaveLength(1);
  });

  it("un nom qui porte une barre oblique part par POST, dans le corps", async () => {
    const cle = `POST compound/name/property/${P_NOM}/JSON name=cis%2Ftrans-citral`;
    const table = { statut: 200, corps: JSON.stringify({ PropertyTable: { Properties: [{ CID: 638011, Title: "Citral", MolecularFormula: "C10H16O", InChIKey: "WTEVQBCEXWBHNA-UHFFFAOYSA-N" }] } }) };
    const { service, pubchem } = pubchemRejoue({ [cle]: [table] });
    expect((await pubchem.parNom("cis/trans-citral")).lignes[0].CID).toBe(638011);
    expect(service.demandes.map(d => d.cle)).toEqual([cle]);
  });

  it("un statut Rouge ralentit : une seconde entre deux demandes", async () => {
    const cle = "GET compound/cid/61031/property/Title,MolecularFormula,InChIKey,MonoisotopicMass/JSON";
    const rouge = {
      statut: 200,
      corps: JSON.stringify({ PropertyTable: { Properties: [{ CID: 61031, Title: "2-Methylundecanal", MolecularFormula: "C12H24O" }] } }),
      entetes: { "X-Throttling-Control": "Request Count status: Red (80%), Request Time status: Green (0%), Service status: Green (10%)" },
    };
    const { service, pubchem } = pubchemRejoue({ [cle]: [rouge] });
    await pubchem.parCid(61031);
    await pubchem.parCid(8194);
    const [a, b] = service.demandes.map(d => d.a);
    expect(b - a).toBeGreaterThanOrEqual(1000);
  });

  it("une adresse bloquée par PubChem arrête tout, sans reprise", async () => {
    const cle = "GET compound/cid/61031/property/Title,MolecularFormula,InChIKey,MonoisotopicMass/JSON";
    const { service, pubchem } = pubchemRejoue({ [cle]: [OCCUPE("On the blacklist. (123)")] });
    await expect(pubchem.parCid(61031)).rejects.toBeInstanceOf(lecture.BlocageDePubchem);
    expect(service.demandes).toHaveLength(1);
    const noir = { ...OCCUPE(), entetes: { "X-Throttling-Control": "Request Count status: Black (100%), Request Time status: Green (0%), Service status: Green (10%)" } };
    await expect(pubchemRejoue({ [cle]: [noir] }).pubchem.parCid(61031)).rejects.toBeInstanceOf(lecture.BlocageDePubchem);
  });
});

describe("--famille=identites : un avis par fiche", () => {
  it("chaque fiche reçoit l'avis attendu, avec sa raison", async () => {
    const { pubchem } = pubchemRejoue();
    const s = sortie();
    const r = await lecture.lireIdentites(fichesIdentites(), [], { pubchem, ecrire: s.ecrire, maintenant: () => 0 });
    for (const f of FICHES_IDENTITES) {
      const ligne = r.lignes.find((l: Record<string, string>) => l.molecule === String(ID + f.decalage));
      expect(ligne?.avis, `fiche ${f.decalage}`).toBe(f.avis);
      expect(ligne?.raison, `fiche ${f.decalage}`).toMatch(f.raison);
    }
    expect(r.avis).toEqual({ conforme: 1, formule: 1, identifiant: 3, "à regarder": 3, "sans réponse": 0 });
  });

  it("les notes : la colonne formula, le nom qui rend un autre CID", async () => {
    const { pubchem } = pubchemRejoue();
    const r = await lecture.lireIdentites(fichesIdentites(), [], { pubchem, ecrire: () => {}, maintenant: () => 0 });
    const de = (d: number) => r.lignes.find((l: Record<string, string>) => l.molecule === String(ID + d));
    expect(de(2).notes).toMatch(/la colonne formula porte la formule de PubChem \(C₁₅H₂₄\)/);
    expect(de(6).notes).toMatch(/le nom rend un autre CID \(5315468\)/);
    expect(de(1).notes).toBe("");
  });

  it("un champ CAS qui porte deux numéros : le premier est lu, et la note le dit", async () => {
    expect(lecture.casALire(" 110-41-8 ")).toEqual({ cas: "110-41-8", note: "" });
    expect(lecture.casALire(null)).toEqual({ cas: null, note: "" });
    const { service, pubchem } = pubchemRejoue();
    const [un] = fichesIdentites();
    const r = await lecture.lireIdentites([{ ...un, cas_number: "110-41-8; 112-54-9" }], [], { pubchem, ecrire: () => {}, maintenant: () => 0 });
    expect(r.lignes[0].avis).toBe("conforme");
    expect(r.lignes[0].notes).toBe("la fiche porte 2 numéros CAS ; le premier est lu");
    expect(r.lignes[0].cas_number).toBe("110-41-8; 112-54-9");
    expect(service.demandes.map(d => d.cle)).toContain(`GET compound/name/110-41-8/property/${P_NOM}/JSON`);
  });

  it("sans CAS : aucune demande par le CAS ; sans identifiant : aucune demande par l'identifiant", async () => {
    const { service, pubchem } = pubchemRejoue();
    const fiches = fichesIdentites().filter(f => f.id === ID + 5 || f.id === ID + 6);
    const r = await lecture.lireIdentites(fiches, [], { pubchem, ecrire: () => {}, maintenant: () => 0 });
    expect(service.demandes.map(d => d.cle)).toEqual([
      "GET compound/cid/11106484/property/Title,MolecularFormula,InChIKey,MonoisotopicMass/JSON",
      `GET compound/name/Epi-beta-santalene/property/${P_NOM}/JSON`,
      `GET compound/name/25532-79-0/property/${P_NOM}/JSON`,
      `GET compound/name/(E)-alpha-bisabolene/property/${P_NOM}/JSON`,
    ]);
    const [cinq, six] = r.lignes;
    expect(cinq.cas_cids).toBe("sans CAS");
    expect(six.cid_titre).toBe("sans identifiant");
  });

  it("la sortie : des lignes à tabulations, la même largeur, le résumé, puis la dernière ligne", async () => {
    const { pubchem } = pubchemRejoue();
    const s = sortie();
    const fiches = fichesIdentites();
    fiches[0].name = "nom\tavec\nune tabulation";
    await lecture.lireIdentites(fiches, [ID + 99], { pubchem, ecrire: s.ecrire, maintenant: () => 0 });
    const [tete, ...reste] = s.lignes;
    expect(tete.split("\t")).toEqual(lecture.COLONNES_IDENTITES);
    const donnees = reste.slice(0, 9);
    for (const l of donnees) expect(l.split("\t")).toHaveLength(lecture.COLONNES_IDENTITES.length);
    expect(donnees[0].split("\t")[1]).toBe("nom avec une tabulation");
    expect(donnees[8].split("\t")[0]).toBe(String(ID + 99));
    expect(donnees[8]).toContain("absente de la base");
    expect(s.lignes.join("\n")).not.toMatch(/\u001b\[/);
    expect(s.lignes).toContain("Base : 8 fiches présentes, dont 1 sans numéro CAS et 1 sans identifiant PubChem.");
    expect(s.lignes).toContain("Avis : conforme 1, formule 1, identifiant 3, à regarder 3, sans réponse 0.");
    expect(s.lignes.at(-1)).toBe("Fiches : 9 ; lues 8 ; sans réponse 0 ; absentes de la base 1.");
  });

  it("une fiche sans réponse n'arrête pas les suivantes", async () => {
    const cle = `GET compound/name/110-41-8/property/${P_NOM}/JSON`;
    const { pubchem } = pubchemRejoue({ [cle]: [OCCUPE(), OCCUPE()] });
    const s = sortie();
    const r = await lecture.lireIdentites(fichesIdentites(), [], { pubchem, ecrire: s.ecrire, maintenant: () => 0 });
    const un = r.lignes.find((l: Record<string, string>) => l.molecule === String(ID + 1));
    expect(un.avis).toBe("sans réponse");
    expect(un.cas_cids).toBe("sans réponse");
    expect(r.lignes).toHaveLength(8);
    expect(s.lignes.at(-1)).toBe("Fiches : 8 ; lues 7 ; sans réponse 1 ; absentes de la base 0.");
  });

  it("bloqué par PubChem : la lecture s'arrête, le reste compte sans réponse, et la sortie le dit", async () => {
    const cle = "GET compound/cid/8194/property/Title,MolecularFormula,InChIKey,MonoisotopicMass/JSON";
    const { service, pubchem } = pubchemRejoue({ [cle]: [OCCUPE("On the blacklist. (123)")] });
    const s = sortie();
    const r = await lecture.lireIdentites(fichesIdentites(), [], { pubchem, ecrire: s.ecrire, maintenant: () => 0 });
    expect(r.bloque).toMatch(/On the blacklist/);
    expect(r.lignes).toHaveLength(2);
    expect(service.demandes.at(-1)?.cle).toBe(cle);
    expect(s.lignes.join("\n")).toMatch(/PubChem refuse cette adresse/);
    expect(s.lignes.at(-1)).toBe("Fiches : 8 ; lues 2 ; sans réponse 6 ; absentes de la base 0.");
  });
});

describe("--famille=noms-qid : lire l'InChIKey", () => {
  it("l'identifiant, le titre, le nom IUPAC, et l'accord avec la fiche", async () => {
    const { service, pubchem } = pubchemRejoue();
    const s = sortie();
    const r = await lecture.lireNomsQid(fichesNomsQid(), { pubchem, ecrire: s.ecrire, maintenant: () => 0 });
    for (const f of FICHES_NOMS_QID.filter(x => x.accord !== null)) {
      expect(r.lignes.find((l: Record<string, string>) => l.molecule === String(ID + f.decalage))?.accord, f.name).toBe(f.accord);
    }
    const un = r.lignes[0];
    expect([un.lu_cids, un.lu_titre, un.lu_iupac]).toEqual(["460", "Guaiacol", "2-methoxyphenol"]);
    expect(service.demandes).toHaveLength(4);
    expect(s.lignes[0].split("\t")).toEqual(lecture.COLONNES_NOMS_QID);
    expect(s.lignes).toContain("Base : 5 noms, dont 4 avec une InChIKey.");
    expect(s.lignes).toContain("Accord : même CID 1, autre CID 1, fiche sans CID 1, InChIKey inconnue de PubChem 1, refusée par PubChem 0, sans InChIKey 1, sans réponse 0.");
    expect(s.lignes.at(-2)).toBe("Durée : 0 s ; 4 demandes à PubChem.");
    expect(s.lignes.at(-1)).toBe("Fiches : 5 ; lues 5 ; sans réponse 0.");
  });

  it("un nom est un identifiant Wikidata : Q suivi de chiffres, rien d'autre", () => {
    for (const f of FICHES_NOMS_QID) expect(lecture.NOM_QID.test(f.name), f.name).toBe(f.accord !== null);
  });
});

describe("la ligne de commande ne fait que lire", () => {
  const lancer = (...args: string[]) =>
    spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, DATABASE_URL: "" }, timeout: 30_000 });

  it("--appliquer est refusé, comme une famille inconnue ou absente", () => {
    for (const args of [["--famille=identites", "--appliquer"], ["--famille=tout"], [], ["--famille=identites", "--ecrire"]]) {
      const r = lancer(...args);
      expect(r.status, args.join(" ")).toBe(2);
    }
    expect(lancer("--appliquer").stderr).toMatch(/ne fait que lire/);
  });

  it("le script n'écrit rien : aucune requête qui modifie la base", () => {
    const code = fs
      .readFileSync(SCRIPT, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    // Le SQL s'écrit en capitales : `.replace(` de JavaScript n'est pas une requête.
    expect(code).not.toMatch(/\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP|CREATE|TRUNCATE)\b/);
    expect(code).not.toMatch(/archiverEtRetirer|enTransaction|archiverParId/);
  });
});
