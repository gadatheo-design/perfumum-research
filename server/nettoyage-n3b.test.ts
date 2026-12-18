/**
 * Lot N3b : identifiants et corrections de fiches, sur la base de test, données synthétiques.
 *
 * Quatre scripts de deploy/nettoyage/, qui n'écrivent que ce que disent les fichiers vérifiés de
 * deploy/nettoyage/n3/ (ici remplacés par des lignes d'essai) : --liste n'écrit rien,
 * --appliquer archive chaque ligne d'abord (archive_valeurs, origine « nettoyage-N3 »), et une
 * relance ne fait rien de plus.
 *   - n3-identifiants : la valeur retenue de chaque paire (QID, clé GBIF, nom latin) ; une paire
 *     sans réponse nette est signalée ; le QID d'une matière rattachée va à son espèce ;
 *   - n3-corrections : nom latin, QID, couples de poivre noir déplacés vers l'espèce (avec un
 *     conflit), QID partagé retiré, mentions retirées des notes, proposition de nom ;
 *   - n3-molecules : une structure corrigée, une laissée, une fiche signalée ;
 *   - n3-restes : un QID vidé sur une matière, un QID posé sur une espèce E et refusé sur une
 *     matière rattachée, une cible dont la lecture n'a aucun énoncé, une autre dont les couples
 *     doivent être retirés d'abord (n3-retrait-cibles-fausses).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as identifiants from "../deploy/nettoyage/n3-identifiants.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as corrections from "../deploy/nettoyage/n3-corrections.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as molecules from "../deploy/nettoyage/n3-molecules.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as restes from "../deploy/nettoyage/n3-restes.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as retrait from "../deploy/nettoyage/n3-retrait-cibles-fausses.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N3 } from "../deploy/nettoyage/n2-commun.mjs";

const ID = 9_890_000;

// n3-identifiants
const A_P225 = ID + 1; // paire tranchée par P225 : le QID absorbé est le bon
const A_GBIF = ID + 2; // paire tranchée par GBIF
const A_FLOUE = ID + 3; // paire sans réponse nette : signalée
const A_LATIN = ID + 4; // nom latin synonyme, corrigé
const A_MATIERE = ID + 5; // matière rattachée : son QID va à l'espèce, elle le perd
const A_ESPECE = ID + 6; // l'espèce de A_MATIERE, sans QID
const A_CHANGEE = ID + 7; // la valeur a changé depuis la lecture : signalée

// n3-corrections
const X = ID + 10; // « Xylopia » qui porte le poivre noir
const POIVRE = ID + 11; // l'espèce du poivre noir (E15)
const G_GARDE = ID + 12; // QID partagé, gardé
const G_PERD = ID + 13; // QID partagé, retiré et remplacé
const SILPHIUM = ID + 14;
const C_MATIERE = ID + 15; // matière rattachée à POIVRE : un QID n'y est pas écrit
const BIGARADIER = ID + 16;
const C_DOUBLE = ID + 17; // le QID retenu est déjà celui d'une fiche d'espèce E : signalé, pas écrit
const E_DOUBLE = ID + 18; // cette fiche d'espèce
const M = [0, ID + 21, ID + 22, ID + 23, ID + 24, ID + 25];
const ACETATE = ID + 26;
const LINALOL = ID + 27;
const NEROLIDOL = ID + 28;
const INDOLE = ID + 29;
const LIEN_DEPLACE = ID + 41;
const LIEN_RESTE = ID + 42;

// n3-molecules
const MOL_FAUSSE = ID + 30;
const MOL_JUSTE = ID + 31;
const MOL_EXTRAIT = ID + 32;
const MOL_BOUGEE = ID + 33;

// n3-restes
const R_MATIERE = ID + 50; // matière au QID d'un autre taxon : vidé
const R_ESPECE = ID + 51; // espèce E sans QID : posé
const R_MAT2 = ID + 52; // matière rattachée à R_ESPECE : refusé
const R_CANNABIS = ID + 53; // QID qui n'est pas un taxon : remplacé
const R_LUE = ID + 54; // fiche lue sous un QID sans énoncé
const R_POSEE = ID + 55; // fiche qui a reçu des couples sous un QID qui n'est pas la plante
const LOT_LECT = ID + 60;
const LOT_APPL = ID + 61;
const LIEN_FAUX = ID + 62;
const BIB = ID + 63;
const CLE_ESPECE = "E991";
const CLE_DOUBLE = "E992";

const QID_ZERO = "Q9890050";
const QID_ENONCES = "Q9890051";

const SOURCE_LOTUS = "LOTUS (Wikidata)";

async function inserer(conn: PoolConnection, table: string, valeurs: Ligne) {
  const cols = Object.keys(valeurs);
  await conn.query(`INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, Object.values(valeurs));
}

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM litterature_liens WHERE id BETWEEN ? AND ? OR plant_id BETWEEN ? AND ?", [ID, ID + 999, ID, ID + 999]);
    await conn.query("DELETE FROM litterature_fiches WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_lotus_enonces WHERE lot_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_lotus_lectures WHERE lot_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM molecule_plant_sources WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM plante_rattachements WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM nettoyage_cles WHERE cle IN (?, ?)", [CLE_ESPECE, CLE_DOUBLE]);
    for (const t of ["litterature_lots", "bibliography_entries", "molecules", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, [ID, ID + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE_N3]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const plante = async (conn: PoolConnection, id: number) =>
  (await lignes(conn, "SELECT id, name, latin_name, wikidata_qid, gbif_id, notes FROM plants WHERE id = ?", [id]))[0];
const molecule = async (conn: PoolConnection, id: number) =>
  (await lignes(conn, "SELECT id, name, cas_number, pubchem_cid, inchi_key, formula, molecularWeight, exact_mass FROM molecules WHERE id = ?", [id]))[0];
const archives = async (conn: PoolConnection) => Number((await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ?", [ORIGINE_N3]))[0].n);
const vide = (v: unknown) => v === null || v === "";

// ─── Les lignes d'essai des fichiers vérifiés ───────────────────────────────

const LIGNES_IDENTIFIANTS = [
  { fiche: String(A_P225), champ: "wikidata_qid", "valeur gardée": "Q9890001", "valeur absorbée": "Q9890002", "valeur retenue": "Q9890002", preuve: "P225 du binôme : Q9890002" },
  { fiche: String(A_GBIF), champ: "gbif_id", "valeur gardée": "9890010", "valeur absorbée": "9890011", "valeur retenue": "9890011", preuve: "GBIF 9890010 SYNONYM → 9890011 ACCEPTED" },
  { fiche: String(A_FLOUE), champ: "wikidata_qid", "valeur gardée": "Q9890003", "valeur absorbée": "Q9890004", "valeur retenue": "", preuve: "aucun des deux n'est juste : paire signalée" },
  { fiche: String(A_LATIN), champ: "latin_name", "valeur gardée": "Planta synonyma", "valeur absorbée": "Planta synonyma", "valeur retenue": "Planta accepta", preuve: "décision de Ted" },
  { fiche: String(A_MATIERE), champ: "wikidata_qid", "valeur gardée": "Q9890005", "valeur absorbée": "Q9890006", "valeur retenue": "Q9890005", preuve: "la gardée est juste" },
  { fiche: String(A_CHANGEE), champ: "wikidata_qid", "valeur gardée": "Q9890007", "valeur absorbée": "Q9890008", "valeur retenue": "Q9890008", preuve: "P225" },
];

const LIGNES_CORRECTIONS = [
  { fiche: String(X), champ: "latin_name", "valeur actuelle": "Piper nigrum", "valeur retenue": "Xylopia aethiopica", action: "écrire", preuve: "P225" },
  { fiche: String(X), champ: "wikidata_qid", "valeur actuelle": "Q43084", "valeur retenue": "Q9890020", action: "écrire", preuve: "P225" },
  { fiche: String(X), champ: "plant_molecules", "valeur actuelle": "5 couples", "valeur retenue": String(POIVRE), action: "déplacer", preuve: "Piper nigrum" },
  { fiche: String(G_GARDE), champ: "wikidata_qid", "valeur actuelle": "Q9890030", "valeur retenue": "Q9890030", action: "garder", preuve: "le genre de la fiche" },
  { fiche: String(G_PERD), champ: "wikidata_qid", "valeur actuelle": "Q9890030", "valeur retenue": "Q9890032", action: "écrire", preuve: "genre" },
  { fiche: String(SILPHIUM), champ: "name", "valeur actuelle": "Silphion d'essai (Silphium sp.)", "valeur retenue": "Silphium perfoliatum (cup plant)", action: "écrire", preuve: "décision de Ted" },
  { fiche: String(SILPHIUM), champ: "notes", "valeur actuelle": "(non relevée)", "valeur retenue": "", action: "retirer les mentions", preuve: "décision de Ted" },
  { fiche: String(SILPHIUM), champ: "plante_rattachements", "valeur actuelle": "(non relevée)", "valeur retenue": "", action: "aucun rattachement", preuve: "décision de Ted" },
  { fiche: String(C_MATIERE), champ: "wikidata_qid", "valeur actuelle": "Q9890015", "valeur retenue": "Q9890016", action: "écrire", preuve: "essai" },
  { fiche: String(BIGARADIER), champ: "name", "valeur actuelle": "Bigaradier d'essai", "valeur retenue": "", action: "proposer", preuve: "décision de Ted" },
  { fiche: String(C_DOUBLE), champ: "wikidata_qid", "valeur actuelle": "Q9890035", "valeur retenue": "Q9890036", action: "écrire", preuve: "P225" },
];

const structure = (cid: string, cle: string, formule: string, masse: string) => [
  ["pubchem_cid", cid],
  ["inchi_key", cle],
  ["formula", formule],
  ["molecularWeight", masse],
];
const LIGNES_MOLECULES = [
  ...structure("8194", "SYNTHETIQUEN3B-UHFFFAOYSA-N", "C12H24O", "184").map(([champ, v]) => ({
    "molécule": String(MOL_FAUSSE), nom: "Aldéhyde d'essai", CAS: "9890-30-1", champ, "valeur actuelle": champ === "pubchem_cid" ? "61031" : "(non relevée)", "valeur PubChem": v, verdict: "corriger", preuve: "CAS → CID 8194",
  })),
  ...structure("7410", "JUSTEC-LEN3B-UHFFFAOYSA-N", "C10H18O", "154").map(([champ, v]) => ({
    "molécule": String(MOL_JUSTE), nom: "Molécule juste", CAS: "9890-31-2", champ, "valeur actuelle": "(non relevée)", "valeur PubChem": v, verdict: "laisser", preuve: "la structure est juste",
  })),
  { "molécule": String(MOL_EXTRAIT), nom: "Extrait d'essai", CAS: "", champ: "(fiche)", "valeur actuelle": "", "valeur PubChem": "", verdict: "vers les matières", preuve: "le moteur ne reporte pas d'une table vers une autre" },
  ...structure("1234", "BOUGEE-N3B-UHFFFAOYSA-N", "C5H8", "68").map(([champ, v]) => ({
    "molécule": String(MOL_BOUGEE), nom: "Molécule déjà changée", CAS: "9890-33-4", champ, "valeur actuelle": champ === "pubchem_cid" ? "999" : "(non relevée)", "valeur PubChem": v, verdict: "corriger", preuve: "CAS → CID 1234",
  })),
];

const LIGNES_RESTES = [
  { "fiche ou ligne": `plants ${R_MATIERE}`, champ: "wikidata_qid", "valeur actuelle": "Q9890040", "valeur retenue": "", action: "vider", preuve: "Q9890040 « un chêne » : vidé" },
  { "fiche ou ligne": `plants ${R_ESPECE} (${CLE_ESPECE})`, champ: "wikidata_qid", "valeur actuelle": "(vide)", "valeur retenue": "Q9890041", action: "poser après P225", preuve: "P225 « Rosa probata » : Q9890041 « Rosa probata », P225 « Rosa probata », rang nothoespèce : juste" },
  { "fiche ou ligne": `plants ${R_MAT2}`, champ: "wikidata_qid", "valeur actuelle": "(vide)", "valeur retenue": "Q9890042", action: "poser après P225", preuve: "P225 « Rosa probata » : Q9890042 « Rosa probata », P225 « Rosa probata » : juste" },
  { "fiche ou ligne": `plants ${R_CANNABIS} (Cannabis)`, champ: "wikidata_qid", "valeur actuelle": "Q9890043", "valeur retenue": "Q9890044", action: "poser après P225", preuve: "binôme « Cannabis probata » : Q9890044 « chanvre », P225 « Cannabis probata », rang espèce : juste ; Q9890043 : pas un taxon" },
  { "fiche ou ligne": `cibles ${QID_ZERO}`, champ: "fiche cible", "valeur actuelle": String(R_LUE), "valeur retenue": "", action: "vider la cible", preuve: "pas une plante" },
  { "fiche ou ligne": `cibles ${QID_ENONCES}`, champ: "fiche cible", "valeur actuelle": String(R_POSEE), "valeur retenue": "", action: "vider la cible", preuve: "pas une plante" },
];
const CIBLES = [
  { QID: QID_ZERO, "fiche cible": "", règle: "pas une plante ; aucune cible" },
  { QID: QID_ENONCES, "fiche cible": "", règle: "pas une plante ; aucune cible" },
];

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const plantes: Array<[number, Ligne]> = [
      [A_P225, { name: "N3B paire P225", latin_name: "Planta prima", wikidata_qid: "Q9890001", gbif_id: "9890100" }],
      [A_GBIF, { name: "N3B paire GBIF", latin_name: "Planta secunda", wikidata_qid: "Q9890009", gbif_id: "9890010" }],
      [A_FLOUE, { name: "N3B paire floue", latin_name: "Planta tertia", wikidata_qid: "Q9890003", gbif_id: null }],
      [A_LATIN, { name: "N3B pois d'essai", latin_name: "Planta synonyma", wikidata_qid: null, gbif_id: null }],
      [A_MATIERE, { name: "N3B bois d'essai", latin_name: "Planta quinta", wikidata_qid: "Q9890005", gbif_id: null }],
      [A_ESPECE, { name: "Planta quinta", latin_name: "Planta quinta", wikidata_qid: null, gbif_id: null }],
      [A_CHANGEE, { name: "N3B changée", latin_name: "Planta septima", wikidata_qid: "Q9890099", gbif_id: null }],
      [X, { name: "N3B Xylopia (poivre de Selim)", latin_name: "Piper nigrum", wikidata_qid: "Q43084", gbif_id: null }],
      [POIVRE, { name: "Piper nigrum d'essai", latin_name: "Piper nigrum", wikidata_qid: null, gbif_id: null }],
      [G_GARDE, { name: "N3B Dracaena spp.", latin_name: "Dracaena", wikidata_qid: "Q9890030", gbif_id: null }],
      [G_PERD, { name: "N3B Gossypium spp.", latin_name: "Gossypium", wikidata_qid: "Q9890030", gbif_id: null }],
      [
        SILPHIUM,
        {
          name: "Silphion d'essai (Silphium sp.)",
          latin_name: "Silphium perfoliatum",
          wikidata_qid: "Q1267255",
          gbif_id: null,
          notes: "Plante vivace des prairies. Le silphion antique de Cyrène a disparu. Riche en acide caféique.",
        },
      ],
      [C_MATIERE, { name: "N3B huile de poivre d'essai", latin_name: null, wikidata_qid: "Q9890015", gbif_id: null }],
      [BIGARADIER, { name: "Bigaradier d'essai", latin_name: "Citrus × aurantium", wikidata_qid: null, gbif_id: null }],
      [C_DOUBLE, { name: "N3B poivre de Selim d'essai", latin_name: "Xylopia probata", wikidata_qid: "Q9890035", gbif_id: null }],
      [E_DOUBLE, { name: "Xylopia probata", latin_name: "Xylopia probata", wikidata_qid: "Q9890036", gbif_id: null }],
      [R_MATIERE, { name: "N3B feuille d'essai", latin_name: null, wikidata_qid: "Q9890040", gbif_id: null }],
      [R_ESPECE, { name: "Rosa probata", latin_name: "Rosa probata", wikidata_qid: null, gbif_id: null }],
      [R_MAT2, { name: "N3B absolue d'essai", latin_name: "Rosa probata", wikidata_qid: null, gbif_id: null }],
      [R_CANNABIS, { name: "N3B Cannabis d'essai", latin_name: "Cannabis probata", wikidata_qid: "Q9890043", gbif_id: null }],
      [R_LUE, { name: "N3B lue sans énoncé", latin_name: null, wikidata_qid: null, gbif_id: null }],
      [R_POSEE, { name: "N3B a reçu des couples", latin_name: null, wikidata_qid: null, gbif_id: null }],
    ];
    for (const [id, v] of plantes) await cloner(conn, "plants", { id, notes: null, ...v }, ID);
    for (const [plant_id, espece_id] of [[A_MATIERE, A_ESPECE], [C_MATIERE, POIVRE], [R_MATIERE, A_ESPECE], [R_MAT2, R_ESPECE]]) {
      await inserer(conn, "plante_rattachements", { plant_id, espece_id, type: "matiere_de", raison: "essai N3B", origine: "nettoyage-N2" });
    }
    await inserer(conn, "nettoyage_cles", { cle: CLE_ESPECE, table_nom: "plants", ligne_id: R_ESPECE });
    await inserer(conn, "nettoyage_cles", { cle: CLE_DOUBLE, table_nom: "plants", ligne_id: E_DOUBLE });

    const mols: Array<[number, string]> = [
      [M[1], "N3B molécule 1"],
      [M[2], "N3B molécule 2"],
      [M[3], "N3B molécule 3"],
      [M[4], "N3B molécule 4"],
      [M[5], "N3B molécule 5"],
      [ACETATE, "Acétate de linalyle"],
      [LINALOL, "Linalol"],
      [NEROLIDOL, "Nérolidol"],
      [INDOLE, "Indole"],
    ];
    for (const [id, name] of mols) await cloner(conn, "molecules", { id, name, cas_number: null, pubchem_cid: null, inchi_key: null }, ID);
    await cloner(conn, "molecules", { id: MOL_FAUSSE, name: "Aldéhyde d'essai", cas_number: "9890-30-1", pubchem_cid: 61031, inchi_key: "NFAVNWJJYQAGNB-UHFFFAOYSA-N", formula: "C12H24O", molecularWeight: 184 }, ID);
    await cloner(conn, "molecules", { id: MOL_JUSTE, name: "Molécule juste", cas_number: "9890-31-2", pubchem_cid: 7410, inchi_key: "JUSTEC-LEN3B-UHFFFAOYSA-N", formula: "C10H18O", molecularWeight: 154 }, ID);
    await cloner(conn, "molecules", { id: MOL_EXTRAIT, name: "Extrait d'essai", cas_number: null, pubchem_cid: null, inchi_key: null }, ID);
    await cloner(conn, "molecules", { id: MOL_BOUGEE, name: "Molécule déjà changée", cas_number: "9890-33-4", pubchem_cid: 555, inchi_key: "AUTRE-N3B-UHFFFAOYSA-N", formula: "C5H8", molecularWeight: 68 }, ID);

    // Les couples de « Xylopia » : trois de poivre noir (source, notes, LOTUS), deux autres.
    await inserer(conn, "plant_molecules", { plant_id: X, molecule_id: M[1], source: SOURCE_LOTUS, notes: "LOTUS par Wikidata, Q1 trouvé dans Q43084" });
    await inserer(conn, "plant_molecules", { plant_id: X, molecule_id: M[2], source: "Piper nigrum (Jirovetz 2002)", percentage: 12.5 });
    await inserer(conn, "plant_molecules", { plant_id: X, molecule_id: M[3], source: "import", notes: "composition reprise de Q43084" });
    await inserer(conn, "plant_molecules", { plant_id: X, molecule_id: M[4], source: "Xylopia aethiopica (Tairu 1999)" });
    await inserer(conn, "plant_molecules", { plant_id: X, molecule_id: M[5], source: null });
    // Conflit : le poivre noir porte déjà (POIVRE, M2), sans pourcentage.
    await inserer(conn, "plant_molecules", { plant_id: POIVRE, molecule_id: M[2], source: "Piper nigrum (fiche d'espèce)", percentage: null });
    await inserer(conn, "molecule_plant_sources", { molecule_id: M[1], plant_id: X, notes: "N3B source du couple 1" });
    await inserer(conn, "molecule_plant_sources", { molecule_id: M[4], plant_id: X, notes: "N3B source du couple 4" });
    await inserer(conn, "litterature_lots", { id: LOT_APPL, nature: "lotus-application", methode: "A", etat: "fini" });
    await inserer(conn, "litterature_lots", { id: LOT_LECT, nature: "lotus-lecture", methode: "A", etat: "fini" });
    await cloner(conn, "bibliography_entries", { id: BIB, entry_key: "l3-n3b-essai", title: "N3B essai", doi: null, wikidata_qid: null }, ID);
    await inserer(conn, "litterature_fiches", { bibliography_entry_id: BIB, methode: "A", lot_id: LOT_APPL, doi: null });
    const lien = (id: number, plant: number, mol: number, qid: string, coupleCree: number) => ({
      id,
      entite_type: "couple",
      entite_id: plant,
      entite_id2: mol,
      bibliography_entry_id: BIB,
      methode: "A",
      source: "LOTUS",
      relation: "rapporte la présence",
      plant_id: plant,
      molecule_id: mol,
      couple_cree: coupleCree,
      reference_wikidata: "Q4115189",
      statut: "automatique",
      detail: `Wikidata P703 : Q${mol} trouvé dans ${qid} ; rapproché par InChIKey ; référence Q4115189`,
      lot_id: LOT_APPL,
    });
    await inserer(conn, "litterature_liens", lien(LIEN_DEPLACE, X, M[1], "Q43084", 0));
    await inserer(conn, "litterature_liens", lien(LIEN_RESTE, X, M[4], "Q2717116", 0));

    // Le bigaradier : acétate de linalyle en tête, nérolidol et indole présents.
    for (const [mol, p] of [[ACETATE, 25], [LINALOL, 20], [NEROLIDOL, 3], [INDOLE, 0.5]] as const) {
      await inserer(conn, "plant_molecules", { plant_id: BIGARADIER, molecule_id: mol, percentage: p, source: "N3B composition" });
    }

    // n3-restes : une lecture sans énoncé ; une lecture avec énoncés, et ce que l'application a posé.
    await inserer(conn, "litterature_lotus_lectures", { lot_id: LOT_LECT, plant_id: R_LUE, plante_qid: QID_ZERO, etat: "lue", enonces: 0 });
    await inserer(conn, "litterature_lotus_lectures", { lot_id: LOT_LECT, plant_id: R_POSEE, plante_qid: QID_ENONCES, etat: "lue", enonces: 1 });
    await inserer(conn, "litterature_lotus_enonces", { lot_id: LOT_LECT, plant_id: R_POSEE, compose_qid: "Q1", molecule_id: M[5], rapproche_par: "inchikey" });
    await inserer(conn, "plant_molecules", {
      plant_id: R_POSEE,
      molecule_id: M[5],
      source: SOURCE_LOTUS,
      notes: `Créé automatiquement par le lot L3 (lot ${LOT_APPL}, 2026-12-17) : LOTUS par Wikidata, Q${M[5]} trouvé dans ${QID_ENONCES}, référence Q4115189.`,
    });
    await inserer(conn, "litterature_liens", lien(LIEN_FAUX, R_POSEE, M[5], QID_ENONCES, 1));
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N3b, A : n3-identifiants", () => {
  it("--liste n'écrit rien et dit, paire par paire, ce qui sera écrit ou signalé", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await identifiants.executer(conn, { appliquer: false, decisions: LIGNES_IDENTIFIANTS });
      expect(r.ecrit).toBe(false);
      expect(await archives(conn)).toBe(avant);
      expect((await plante(conn, A_P225)).wikidata_qid).toBe("Q9890001");
      const etat = (id: number) => r.lignes.find((l: { fiche: number }) => l.fiche === id).etat;
      expect(etat(A_P225)).toBe("à écrire");
      expect(etat(A_GBIF)).toBe("à écrire");
      expect(etat(A_FLOUE)).toBe("signalée");
      expect(etat(A_LATIN)).toBe("à écrire");
      expect(etat(A_MATIERE)).toBe("à écrire");
      expect(etat(A_CHANGEE)).toBe("signalée");
      expect(identifiants.decrire(r)).toContain("Rien n'a été écrit");
    });
  });

  it("--appliquer écrit les valeurs retenues, archive d'abord ; la matière perd son QID, l'espèce le reçoit", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await identifiants.executer(conn, { appliquer: true, decisions: LIGNES_IDENTIFIANTS });
      expect(r.ecrit).toBe(true);
      expect((await plante(conn, A_P225)).wikidata_qid).toBe("Q9890002");
      expect((await plante(conn, A_GBIF)).gbif_id).toBe("9890011");
      expect((await plante(conn, A_FLOUE)).wikidata_qid).toBe("Q9890003");
      expect((await plante(conn, A_LATIN)).latin_name).toBe("Planta accepta");
      expect(vide((await plante(conn, A_MATIERE)).wikidata_qid)).toBe(true);
      expect((await plante(conn, A_ESPECE)).wikidata_qid).toBe("Q9890005");
      expect((await plante(conn, A_CHANGEE)).wikidata_qid).toBe("Q9890099");
      // Une archive par fiche écrite : A_P225, A_GBIF, A_LATIN, A_MATIERE, A_ESPECE.
      expect((await archives(conn)) - avant).toBe(5);
      const [a] = await lignes(conn, "SELECT valeurs, raison FROM archive_valeurs WHERE origine = ? AND table_nom = 'plants' AND ligne_id = ?", [ORIGINE_N3, A_P225]);
      expect((a.valeurs as Ligne).wikidata_qid).toBe("Q9890001");
      expect(String(a.raison)).toMatch(/N3b/);
    });
  });

  it("relancé, il n'écrit plus rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await identifiants.executer(conn, { appliquer: true, decisions: LIGNES_IDENTIFIANTS });
      expect(await archives(conn)).toBe(avant);
      expect(r.comptes.ecrites).toBe(0);
      expect(r.lignes.filter((l: { etat: string }) => l.etat === "déjà").length).toBe(4);
    });
  });
});

describe("lot N3b, B : n3-corrections", () => {
  it("--liste détaille les couples par source et propose un nom pour le bigaradier, sans rien écrire", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await corrections.executer(conn, { appliquer: false, decisions: LIGNES_CORRECTIONS });
      expect(r.ecrit).toBe(false);
      expect(await archives(conn)).toBe(avant);
      const d = r.deplacement;
      expect(d.de).toBe(X);
      expect(d.vers).toBe(POIVRE);
      expect(d.aDeplacer.map((c: { molecule: number }) => c.molecule).sort()).toEqual([M[1], M[2], M[3]]);
      expect(d.restent.map((c: { molecule: number }) => c.molecule).sort()).toEqual([M[4], M[5]]);
      expect(d.parSource.find((s: { source: string }) => s.source === SOURCE_LOTUS)).toMatchObject({ deplaces: 1, restent: 0 });
      expect(d.conflits).toBe(1);
      expect(r.proposition).toMatchObject({ fiche: BIGARADIER, nom: "néroli" });
      expect(r.lignes.find((l: { fiche: number }) => l.fiche === C_MATIERE).etat).toBe("signalée");
      // Le QID retenu est déjà celui de la fiche d'espèce E992 : une seconde fiche du taxon, signalée.
      const double = r.lignes.find((l: { fiche: number }) => l.fiche === C_DOUBLE);
      expect(double.etat).toBe("signalée");
      expect(double.motif).toContain(CLE_DOUBLE);
      expect(double.motif).toContain(String(E_DOUBLE));
      const mentions = r.lignes.find((l: { champ: string }) => l.champ === "notes");
      expect(mentions.retirees).toEqual(["Le silphion antique de Cyrène a disparu."]);
      const texte = corrections.decrire(r);
      expect(texte).toContain(SOURCE_LOTUS);
      expect(texte).toContain("néroli");
      expect(texte).toContain("Rien n'a été écrit");
    });
  });

  it("--appliquer : nom latin et QID écrits, couples de poivre noir déplacés (conflit réglé), QID partagé retiré, mentions retirées", async () => {
    await withMysqlConnection(async conn => {
      const r = await corrections.executer(conn, { appliquer: true, decisions: LIGNES_CORRECTIONS });
      expect(r.ecrit).toBe(true);
      const x = await plante(conn, X);
      expect(x.latin_name).toBe("Xylopia aethiopica");
      expect(x.wikidata_qid).toBe("Q9890020");
      const couples = async (p: number) => (await lignes(conn, "SELECT molecule_id, source, percentage FROM plant_molecules WHERE plant_id = ? ORDER BY molecule_id", [p])).map(c => Number(c.molecule_id));
      expect(await couples(X)).toEqual([M[4], M[5]]);
      expect(await couples(POIVRE)).toEqual([M[1], M[2], M[3]]);
      // Le couple existant est gardé, complété du pourcentage du couple déplacé.
      const [c2] = await lignes(conn, "SELECT source, percentage FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [POIVRE, M[2]]);
      expect(c2.source).toBe("Piper nigrum (fiche d'espèce)");
      expect(Number(c2.percentage)).toBe(12.5);
      // Le lien du couple déplacé suit ; celui d'un couple qui reste ne bouge pas.
      const [l1] = await lignes(conn, "SELECT entite_id, plant_id FROM litterature_liens WHERE id = ?", [LIEN_DEPLACE]);
      expect([Number(l1.entite_id), Number(l1.plant_id)]).toEqual([POIVRE, POIVRE]);
      const [l2] = await lignes(conn, "SELECT entite_id, plant_id FROM litterature_liens WHERE id = ?", [LIEN_RESTE]);
      expect([Number(l2.entite_id), Number(l2.plant_id)]).toEqual([X, X]);
      const sources = await lignes(conn, "SELECT molecule_id, plant_id FROM molecule_plant_sources WHERE plant_id IN (?, ?) ORDER BY molecule_id", [X, POIVRE]);
      expect(sources.map(s => [Number(s.molecule_id), Number(s.plant_id)])).toEqual([[M[1], POIVRE], [M[4], X]]);
      // Le couple en conflit est archivé avant d'être retiré.
      const [arch] = await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ? AND table_nom = 'plant_molecules'", [ORIGINE_N3]);
      expect(Number(arch.n)).toBeGreaterThanOrEqual(3);

      expect((await plante(conn, G_GARDE)).wikidata_qid).toBe("Q9890030");
      expect((await plante(conn, G_PERD)).wikidata_qid).toBe("Q9890032");
      const s = await plante(conn, SILPHIUM);
      expect(s.name).toBe("Silphium perfoliatum (cup plant)");
      expect(s.notes).toBe("Plante vivace des prairies. Riche en acide caféique.");
      expect(s.wikidata_qid).toBe("Q1267255");
      expect((await plante(conn, C_MATIERE)).wikidata_qid).toBe("Q9890015");
      expect((await plante(conn, C_DOUBLE)).wikidata_qid).toBe("Q9890035");
      expect((await plante(conn, BIGARADIER)).name).toBe("Bigaradier d'essai");
    });
  });

  it("relancé, il n'écrit plus rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await corrections.executer(conn, { appliquer: true, decisions: LIGNES_CORRECTIONS });
      expect(await archives(conn)).toBe(avant);
      expect(r.comptes.ecrites).toBe(0);
      expect(r.deplacement.aDeplacer).toEqual([]);
    });
  });
});

describe("lot N3b, C : n3-molecules", () => {
  it("--liste : une structure à corriger, une laissée, un extrait signalé, une valeur changée signalée", async () => {
    await withMysqlConnection(async conn => {
      const r = await molecules.executer(conn, { appliquer: false, decisions: LIGNES_MOLECULES });
      const etat = (id: number) => r.molecules.find((m: { molecule: number }) => m.molecule === id).etat;
      expect(etat(MOL_FAUSSE)).toBe("à corriger");
      expect(etat(MOL_JUSTE)).toBe("laissée");
      expect(etat(MOL_EXTRAIT)).toBe("signalée");
      expect(etat(MOL_BOUGEE)).toBe("signalée");
      expect((await molecule(conn, MOL_FAUSSE)).pubchem_cid).toBe(61031);
      expect(molecules.decrire(r)).toContain("Rien n'a été écrit");
    });
  });

  it("--appliquer corrige la structure fausse, archive d'abord, et ne touche pas aux autres ; relancé, rien de plus", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      await molecules.executer(conn, { appliquer: true, decisions: LIGNES_MOLECULES });
      const m = await molecule(conn, MOL_FAUSSE);
      expect(m).toMatchObject({ pubchem_cid: 8194, inchi_key: "SYNTHETIQUEN3B-UHFFFAOYSA-N", formula: "C12H24O", molecularWeight: 184 });
      expect((await archives(conn)) - avant).toBe(1);
      expect(await molecule(conn, MOL_JUSTE)).toMatchObject({ pubchem_cid: 7410, inchi_key: "JUSTEC-LEN3B-UHFFFAOYSA-N" });
      expect(await molecule(conn, MOL_BOUGEE)).toMatchObject({ pubchem_cid: 555, inchi_key: "AUTRE-N3B-UHFFFAOYSA-N" });
      expect((await molecule(conn, MOL_EXTRAIT)).name).toBe("Extrait d'essai");
      const r = await molecules.executer(conn, { appliquer: true, decisions: LIGNES_MOLECULES });
      expect(r.molecules.find((x: { molecule: number }) => x.molecule === MOL_FAUSSE).etat).toBe("déjà");
      expect((await archives(conn)) - avant).toBe(1);
    });
  });
});

describe("lot N3b, D : n3-restes", () => {
  it("une cible dont la lecture a des énoncés et des couples posés arrête le script sur ce QID, avec la ligne à ajouter au retrait", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await restes.executer(conn, { appliquer: true, decisions: LIGNES_RESTES, cibles: CIBLES });
      expect(r.ecrit).toBe(false);
      expect(await archives(conn)).toBe(avant);
      const zero = r.lignes.find((l: { qid?: string }) => l.qid === QID_ZERO);
      expect(zero).toMatchObject({ etat: "vidée sans retrait", lectures: 1, enonces: 0, liens: 0 });
      const enonces = r.lignes.find((l: { qid?: string }) => l.qid === QID_ENONCES);
      expect(enonces).toMatchObject({ etat: "signalée", enonces: 1, liens: 1 });
      expect(enonces.aRetirer).toEqual([{ QID: QID_ENONCES, fiche: String(R_POSEE), lot: String(LOT_APPL) }]);
      expect(r.arrete).toMatch(QID_ENONCES);
      expect(restes.decrire(r)).toContain(`${QID_ENONCES}\t${R_POSEE}\t${LOT_APPL}`);
      expect(vide((await plante(conn, R_MATIERE)).wikidata_qid)).toBe(false);
    });
  });

  it("après le retrait des couples (n3-retrait-cibles-fausses), --appliquer vide, pose, remplace, et refuse un QID sur une matière rattachée", async () => {
    await withMysqlConnection(async conn => {
      await retrait.executer(conn, { appliquer: true, decisions: [{ QID: QID_ENONCES, fiche: String(R_POSEE), lot: String(LOT_APPL), raison: "essai N3B" }] });
      const r = await restes.executer(conn, { appliquer: true, decisions: LIGNES_RESTES, cibles: CIBLES });
      expect(r.arrete).toBeNull();
      expect(r.ecrit).toBe(true);
      expect(r.lignes.find((l: { qid?: string }) => l.qid === QID_ENONCES)).toMatchObject({ etat: "vidée, couples déjà retirés", liens: 0 });
      expect(vide((await plante(conn, R_MATIERE)).wikidata_qid)).toBe(true);
      expect((await plante(conn, R_ESPECE)).wikidata_qid).toBe("Q9890041");
      expect(vide((await plante(conn, R_MAT2)).wikidata_qid)).toBe(true);
      expect(r.lignes.find((l: { fiche?: number }) => l.fiche === R_MAT2)).toMatchObject({ etat: "signalée" });
      expect(r.lignes.find((l: { fiche?: number }) => l.fiche === R_MAT2).motif).toMatch(/matière rattachée/);
      expect((await plante(conn, R_CANNABIS)).wikidata_qid).toBe("Q9890044");
      const [a] = await lignes(conn, "SELECT valeurs FROM archive_valeurs WHERE origine = ? AND table_nom = 'plants' AND ligne_id = ?", [ORIGINE_N3, R_CANNABIS]);
      expect((a.valeurs as Ligne).wikidata_qid).toBe("Q9890043");
    });
  });

  it("relancé, il n'écrit plus rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await restes.executer(conn, { appliquer: true, decisions: LIGNES_RESTES, cibles: CIBLES });
      expect(await archives(conn)).toBe(avant);
      expect(r.comptes.ecrites).toBe(0);
    });
  });

  it("une cible encore écrite dans le fichier des cibles est signalée", async () => {
    await withMysqlConnection(async conn => {
      const r = await restes.executer(conn, { appliquer: false, decisions: LIGNES_RESTES, cibles: [{ ...CIBLES[0], "fiche cible": String(R_LUE) }, CIBLES[1]] });
      expect(r.lignes.find((l: { qid?: string }) => l.qid === QID_ZERO)).toMatchObject({ etat: "signalée" });
      expect(r.lignes.find((l: { qid?: string }) => l.qid === QID_ZERO).motif).toMatch(/n2-lotus-cibles/);
    });
  });
});
