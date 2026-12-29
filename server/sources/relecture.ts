/**
 * Lot L2, étape 3 : relire et valider les sources de Ted (administration).
 *
 * Lectures des documents, des énoncés et de la fiche d'une Entrée ; deux
 * écritures, chacune précédée de l'archivage de la ligne :
 *   - un document : statut (à classer, intégré, exclu) et origine ;
 *   - un énoncé : statut (Canonique, À vérifier, Rejetée), date, justification.
 * Rien ici ne rend un document public.
 */
import type { PoolConnection } from "mysql2/promise";
import { sqlInt } from "../db/sqlInt";
import { archiverLigne } from "./import";
import { CONDITION_DE_LA_REGLE } from "./publicationEnonces";

export const STATUTS_DOCUMENT = ["a_classer", "integre", "exclu"] as const;
export const ORIGINES_DOCUMENT = ["ted", "ia", "mixte", "inconnue"] as const;
/** Les statuts qu'on donne sur le site ; « Candidate » vient d'une méthode, pas d'une relecture. */
export const STATUTS_VALIDATION = ["Canonique", "À vérifier", "Rejetée"] as const;
export const ORIGINE_RELECTURE = "administration : relecture des sources";

type Ligne = Record<string, any>;

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

const valeursComptees = async (conn: PoolConnection, table: string, colonne: string) =>
  (
    await lignes(
      conn,
      `SELECT \`${colonne}\` AS valeur, COUNT(*) AS n FROM \`${table}\` GROUP BY \`${colonne}\` ORDER BY n DESC, valeur`
    )
  ).map(r => ({ valeur: r.valeur as string | null, n: Number(r.n) }));

// ── Documents ────────────────────────────────────────────────────────────────

export type FiltresDocuments = {
  type?: string;
  nature?: string;
  statut?: string;
  /** Une origine, ou « aucune » pour une origine pas encore remplie. */
  origine?: string;
  q?: string;
  limite?: number;
  decalage?: number;
};

export async function filtresDocuments(conn: PoolConnection) {
  return {
    types: await valeursComptees(conn, "documents_travail", "type"),
    natures: await valeursComptees(conn, "documents_travail", "nature"),
    statuts: await valeursComptees(conn, "documents_travail", "statut"),
    origines: await valeursComptees(conn, "documents_travail", "origine"),
  };
}

export async function listeDocuments(conn: PoolConnection, f: FiltresDocuments) {
  const conditions: string[] = [];
  const params: unknown[] = [];
  for (const [colonne, valeur] of [["type", f.type], ["nature", f.nature], ["statut", f.statut]] as const) {
    if (valeur) {
      conditions.push(`d.\`${colonne}\` = ?`);
      params.push(valeur);
    }
  }
  if (f.origine === "aucune") conditions.push("d.origine IS NULL");
  else if (f.origine) {
    conditions.push("d.origine = ?");
    params.push(f.origine);
  }
  if (f.q) {
    conditions.push("(d.titre LIKE ? OR d.notion_id LIKE ? OR d.rubrique LIKE ?)");
    params.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const limite = sqlInt(f.limite ?? 100, { min: 1, max: 500 });
  const decalage = sqlInt(f.decalage ?? 0, { min: 0, max: 1_000_000 });
  const [{ total }] = await lignes(conn, `SELECT COUNT(*) AS total FROM documents_travail d ${where}`, params);
  const rows = await lignes(
    conn,
    `SELECT d.id, d.notion_id, d.titre, d.type, d.nature, d.rubrique, d.pourquoi, d.statut, d.origine, d.origine_ia,
            d.public, CHAR_LENGTH(d.texte_markdown) AS longueur, d.importe_le, d.modifie_le,
            (SELECT COUNT(*) FROM document_entree_liens l WHERE l.document_id = d.id) AS entrees,
            (SELECT COUNT(*) FROM enonce_document_liens l WHERE l.document_id = d.id) AS enonces
       FROM documents_travail d ${where}
      ORDER BY d.titre, d.id LIMIT ${limite} OFFSET ${decalage}`,
    params
  );
  return {
    total: Number(total),
    lignes: rows.map(r => ({
      id: Number(r.id),
      notionId: r.notion_id as string,
      titre: r.titre as string,
      type: r.type as string | null,
      nature: r.nature as string | null,
      rubrique: r.rubrique as string | null,
      pourquoi: r.pourquoi as string | null,
      statut: r.statut as string,
      origine: r.origine as string | null,
      origineIa: r.origine_ia as string | null,
      public: Boolean(r.public),
      longueur: r.longueur == null ? 0 : Number(r.longueur),
      entrees: Number(r.entrees),
      enonces: Number(r.enonces),
      importeLe: r.importe_le as Date,
      modifieLe: r.modifie_le as Date,
    })),
  };
}

export async function lireDocument(conn: PoolConnection, id: number) {
  const [d] = await lignes(conn, "SELECT * FROM documents_travail WHERE id = ?", [id]);
  if (!d) return null;
  const entrees = await lignes(
    conn,
    `SELECT be.id, be.title, be.year, be.doi, en.cle_paquet
       FROM document_entree_liens l
       JOIN bibliography_entries be ON be.id = l.bibliography_entry_id
       LEFT JOIN entrees_notion en ON en.bibliography_entry_id = be.id
      WHERE l.document_id = ? ORDER BY en.cle_paquet, be.id`,
    [id]
  );
  const enonces = await lignes(
    conn,
    `SELECT e.id, e.cle, e.assertion, e.statut FROM enonce_document_liens l JOIN enonces e ON e.id = l.enonce_id
      WHERE l.document_id = ? ORDER BY e.cle`,
    [id]
  );
  return {
    id: Number(d.id),
    notionId: d.notion_id as string,
    titre: d.titre as string,
    type: d.type as string | null,
    nature: d.nature as string | null,
    rubrique: d.rubrique as string | null,
    ligneDeLaBase: d.ligne_de_la_base as string | null,
    pourquoi: d.pourquoi as string | null,
    texteMarkdown: d.texte_markdown as string | null,
    indicesOrigine: (d.indices_origine ?? null) as unknown,
    origine: d.origine as string | null,
    origineIa: d.origine_ia as string | null,
    statut: d.statut as string,
    public: Boolean(d.public),
    paquetOrigine: d.paquet_origine as string | null,
    importId: d.import_id == null ? null : Number(d.import_id),
    importeLe: d.importe_le as Date,
    modifieLe: d.modifie_le as Date,
    entrees: entrees.map(e => ({
      id: Number(e.id),
      titre: e.title as string,
      annee: e.year == null ? null : Number(e.year),
      doi: e.doi as string | null,
      cle: e.cle_paquet as string | null,
    })),
    enonces: enonces.map(e => ({ id: Number(e.id), cle: e.cle as string, assertion: e.assertion as string, statut: e.statut as string })),
  };
}

export async function modifierDocument(
  conn: PoolConnection,
  id: number,
  changement: { statut?: string; origine?: string | null; origineIa?: string | null },
  userId: number | null
) {
  const valeurs: Ligne = {};
  if (changement.statut !== undefined) valeurs.statut = changement.statut;
  if (changement.origine !== undefined) valeurs.origine = changement.origine;
  if (changement.origineIa !== undefined) valeurs.origine_ia = changement.origineIa;
  // L'origine « IA » ou « mixte » dit laquelle ; une autre origine n'en dit pas.
  if (changement.origine !== undefined && changement.origine !== "ia" && changement.origine !== "mixte") valeurs.origine_ia = null;
  if (!Object.keys(valeurs).length) return false;
  await conn.beginTransaction();
  try {
    const [avant] = await lignes(conn, "SELECT id FROM documents_travail WHERE id = ? FOR UPDATE", [id]);
    if (!avant) {
      await conn.rollback();
      return false;
    }
    await archiverLigne(conn, "documents_travail", id, `relecture : ${Object.keys(valeurs).join(", ")}${userId ? ` (compte ${userId})` : ""}`, ORIGINE_RELECTURE, null);
    const colonnes = Object.keys(valeurs);
    await conn.query(`UPDATE documents_travail SET ${colonnes.map(c => `\`${c}\` = ?`).join(", ")} WHERE id = ?`, [
      ...colonnes.map(c => valeurs[c]),
      id,
    ]);
    await conn.commit();
    return true;
  } catch (error) {
    await conn.rollback();
    throw error;
  }
}

// ── Énoncés ──────────────────────────────────────────────────────────────────

/** Lot I1 : trois états qui se partagent les énoncés ; « masques » : ni publics, ni en attente (masqués ou rejetés). */
export const ETATS_DE_PUBLICATION = ["publics", "masques", "en_attente"] as const;

export type FiltresEnonces = {
  statut?: string;
  typeRelation?: string;
  documentId?: number;
  entreeId?: number;
  publication?: (typeof ETATS_DE_PUBLICATION)[number];
  /** Lot I1 : le dernier import qui a écrit l'énoncé (enonces.import_id). */
  importId?: number | "aucun";
  natureDuLien?: string;
  q?: string;
  limite?: number;
  decalage?: number;
};

export async function filtresEnonces(conn: PoolConnection) {
  return {
    statuts: await valeursComptees(conn, "enonces", "statut"),
    typesRelation: await valeursComptees(conn, "enonces", "type_relation"),
    // Lot I1.
    naturesDuLien: await valeursComptees(conn, "enonces", "nature_du_lien"),
    imports: (
      await lignes(
        conn,
        `SELECT e.import_id, COUNT(*) AS n, MAX(COALESCE(i.paquet_origine, i.nom_fichier)) AS origine
           FROM enonces e LEFT JOIN sources_imports i ON i.id = e.import_id
          GROUP BY e.import_id ORDER BY e.import_id IS NULL, e.import_id DESC`
      )
    ).map(r => ({ importId: r.import_id == null ? null : Number(r.import_id), origine: (r.origine ?? null) as string | null, n: Number(r.n) })),
  };
}

const ENONCE_COLONNES = `e.id, e.cle, e.assertion, e.sujet, e.predicat, e.objet, e.type_relation, e.statut, e.niveau_preuve,
  e.confiance, DATE_FORMAT(e.date_verification, '%Y-%m-%d') AS date_verification, e.methode, e.sujet_type, e.sujet_ref_id,
  e.objet_type, e.objet_ref_id, e.statut_modifie_le, e.echelle, e.publique, e.publie_le, e.publie_par,
  e.import_id, e.nature_du_lien`;

function enonceResume(r: Ligne) {
  return {
    id: Number(r.id),
    cle: r.cle as string,
    assertion: r.assertion as string,
    sujet: r.sujet as string | null,
    predicat: r.predicat as string | null,
    objet: r.objet as string | null,
    typeRelation: r.type_relation as string | null,
    statut: r.statut as string,
    niveauPreuve: r.niveau_preuve as string | null,
    confiance: r.confiance as string | null,
    dateVerification: r.date_verification as string | null,
    methode: r.methode as string,
    sujetType: r.sujet_type as string | null,
    sujetRefId: r.sujet_ref_id == null ? null : Number(r.sujet_ref_id),
    objetType: r.objet_type as string | null,
    objetRefId: r.objet_ref_id == null ? null : Number(r.objet_ref_id),
    statutModifieLe: (r.statut_modifie_le ?? null) as Date | null,
    // Lot S1.
    echelle: (r.echelle || null) as string | null,
    publique: Number(r.publique) === 1,
    publieLe: (r.publie_le ?? null) as Date | null,
    publiePar: r.publie_par == null ? null : Number(r.publie_par),
    // Lot I1.
    importId: r.import_id == null ? null : Number(r.import_id),
    natureDuLien: (r.nature_du_lien || null) as string | null,
  };
}

export async function listeEnonces(conn: PoolConnection, f: FiltresEnonces) {
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (f.statut) {
    conditions.push("e.statut = ?");
    params.push(f.statut);
  }
  if (f.typeRelation === "aucun") conditions.push("e.type_relation IS NULL");
  else if (f.typeRelation) {
    conditions.push("e.type_relation = ?");
    params.push(f.typeRelation);
  }
  if (f.documentId) {
    conditions.push("EXISTS (SELECT 1 FROM enonce_document_liens l WHERE l.enonce_id = e.id AND l.document_id = ?)");
    params.push(f.documentId);
  }
  if (f.entreeId) {
    conditions.push("EXISTS (SELECT 1 FROM enonce_entree_liens l WHERE l.enonce_id = e.id AND l.bibliography_entry_id = ?)");
    params.push(f.entreeId);
  }
  if (f.publication === "publics") conditions.push("e.publique = 1");
  else if (f.publication === "en_attente") conditions.push(`(${CONDITION_DE_LA_REGLE})`);
  else if (f.publication === "masques") conditions.push(`e.publique = 0 AND NOT (${CONDITION_DE_LA_REGLE})`);
  if (f.importId === "aucun") conditions.push("e.import_id IS NULL");
  else if (f.importId) {
    conditions.push("e.import_id = ?");
    params.push(f.importId);
  }
  if (f.natureDuLien === "aucune") conditions.push("(e.nature_du_lien IS NULL OR e.nature_du_lien = '')");
  else if (f.natureDuLien) {
    conditions.push("e.nature_du_lien = ?");
    params.push(f.natureDuLien);
  }
  if (f.q) {
    conditions.push("(e.cle LIKE ? OR e.assertion LIKE ? OR e.sujet LIKE ? OR e.objet LIKE ?)");
    params.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const limite = sqlInt(f.limite ?? 100, { min: 1, max: 500 });
  const decalage = sqlInt(f.decalage ?? 0, { min: 0, max: 1_000_000 });
  const [{ total }] = await lignes(conn, `SELECT COUNT(*) AS total FROM enonces e ${where}`, params);
  const rows = await lignes(conn, `SELECT ${ENONCE_COLONNES} FROM enonces e ${where} ORDER BY e.cle LIMIT ${limite} OFFSET ${decalage}`, params);
  return { total: Number(total), lignes: rows.map(enonceResume) };
}

export async function lireEnonce(conn: PoolConnection, id: number) {
  const [e] = await lignes(
    conn,
    `SELECT e.*, DATE_FORMAT(e.date_verification, '%Y-%m-%d') AS date_verification FROM enonces e WHERE e.id = ?`,
    [id]
  );
  if (!e) return null;
  const documents = await lignes(
    conn,
    `SELECT d.id, d.notion_id, d.titre, d.statut FROM enonce_document_liens l JOIN documents_travail d ON d.id = l.document_id
      WHERE l.enonce_id = ? ORDER BY d.titre`,
    [id]
  );
  const entrees = await lignes(
    conn,
    `SELECT be.id, be.title, be.year, en.cle_paquet FROM enonce_entree_liens l
       JOIN bibliography_entries be ON be.id = l.bibliography_entry_id
       LEFT JOIN entrees_notion en ON en.bibliography_entry_id = be.id
      WHERE l.enonce_id = ? ORDER BY en.cle_paquet, be.id`,
    [id]
  );
  return {
    ...enonceResume(e),
    dateVerificationTexte: e.date_verification_texte as string | null,
    justification: e.justification as string | null,
    conditions: e.conditions as string | null,
    mecanisme: e.mecanisme as string | null,
    typeTransformation: e.type_transformation as string | null,
    entreeAvantTransformation: e.entree_avant_transformation as string | null,
    entreeApresTransformation: e.entree_apres_transformation as string | null,
    produitsEmissions: e.produits_emissions as string | null,
    effetOlfactif: e.effet_olfactif as string | null,
    echelle: e.echelle as string | null,
    reversibilite: e.reversibilite as string | null,
    processusCentral: e.processus_central as string | null,
    etiquettes: (Array.isArray(e.etiquettes) ? e.etiquettes : []) as string[],
    portee: (e.portee ?? null) as string | null,
    referenceVerifiee: (e.reference_verifiee ?? null) as string | null,
    sourcesTexte: e.sources_texte as string | null,
    sujetSurLeSite: e.sujet_sur_le_site as string | null,
    objetSurLeSite: e.objet_sur_le_site as string | null,
    extrait: e.extrait as string | null,
    creeLe: e.cree_le as Date,
    modifieLe: e.modifie_le as Date,
    documents: documents.map(d => ({ id: Number(d.id), notionId: d.notion_id as string, titre: d.titre as string, statut: d.statut as string })),
    entrees: entrees.map(x => ({ id: Number(x.id), titre: x.title as string, annee: x.year == null ? null : Number(x.year), cle: x.cle_paquet as string | null })),
  };
}

export async function changerStatutEnonce(
  conn: PoolConnection,
  id: number,
  changement: { statut: string; date: string; justification: string },
  userId: number | null
) {
  await conn.beginTransaction();
  try {
    const [avant] = await lignes(conn, "SELECT id, statut FROM enonces WHERE id = ? FOR UPDATE", [id]);
    if (!avant) {
      await conn.rollback();
      return false;
    }
    await archiverLigne(
      conn,
      "enonces",
      id,
      `relecture : statut ${avant.statut} → ${changement.statut}${userId ? ` (compte ${userId})` : ""}`,
      ORIGINE_RELECTURE,
      null
    );
    await conn.query(
      `UPDATE enonces SET statut = ?, date_verification = ?, date_verification_texte = NULL, justification = ?,
              statut_modifie_le = CURRENT_TIMESTAMP WHERE id = ?`,
      [changement.statut, changement.date, changement.justification, id]
    );
    // Lot S1 : un énoncé rejeté quitte le site public du même geste. Celui qu'une personne a masqué
    // garde sa marque : il reste masqué quel que soit son statut.
    if (changement.statut === "Rejetée") {
      await conn.query("UPDATE enonces SET publique = 0, publie_le = NULL, publie_par = NULL WHERE id = ? AND publique = 1", [id]);
    }
    await conn.commit();
    return true;
  } catch (error) {
    await conn.rollback();
    throw error;
  }
}

// ── Fiche d'une Entrée ───────────────────────────────────────────────────────

export async function ficheEntree(conn: PoolConnection, id: number) {
  const [f] = await lignes(
    conn,
    "SELECT id, entry_key, entry_type, title, authors, year, journal, publisher, doi, url FROM bibliography_entries WHERE id = ?",
    [id]
  );
  if (!f) return null;
  const [n] = await lignes(conn, "SELECT * FROM entrees_notion WHERE bibliography_entry_id = ?", [id]);
  const documents = await lignes(
    conn,
    `SELECT d.id, d.notion_id, d.titre, d.type, d.nature, d.statut, d.origine FROM document_entree_liens l
       JOIN documents_travail d ON d.id = l.document_id WHERE l.bibliography_entry_id = ? ORDER BY d.titre`,
    [id]
  );
  const enonces = await lignes(
    conn,
    `SELECT ${ENONCE_COLONNES} FROM enonce_entree_liens l JOIN enonces e ON e.id = l.enonce_id
      WHERE l.bibliography_entry_id = ? ORDER BY e.cle`,
    [id]
  );
  return {
    fiche: {
      id: Number(f.id),
      entryKey: f.entry_key as string,
      type: f.entry_type as string,
      titre: f.title as string,
      auteurs: f.authors as string | null,
      annee: f.year == null ? null : Number(f.year),
      revue: (f.journal ?? f.publisher ?? null) as string | null,
      doi: f.doi as string | null,
      url: f.url as string | null,
    },
    notion: n
      ? {
          clePaquet: n.cle_paquet as string | null,
          methode: n.methode as string,
          creeeParImport: Boolean(n.creee_par_import),
          rapprocheePar: n.rapprochee_par as string | null,
          doi: n.doi as string | null,
          titre: n.titre as string | null,
          auteurs: n.auteurs as string | null,
          annee: n.annee == null ? null : Number(n.annee),
          type: n.type as string | null,
          origine: n.origine as string | null,
          titreOpenalex: n.titre_openalex as string | null,
          anneeOpenalex: n.annee_openalex == null ? null : Number(n.annee_openalex),
          statutDoi: n.statut_doi as string | null,
          aRegarder: n.a_regarder as string | null,
          creeLe: n.cree_le as Date,
          // Lot L2, suite : une fiche créée par l'import reste masquée jusqu'à sa publication.
          publique: Boolean(Number(n.publique)),
          masquee: Boolean(Number(n.creee_par_import)) && !Number(n.publique),
          publieeLe: (n.publiee_le ?? null) as Date | null,
          publieePar: n.publiee_par == null ? null : Number(n.publiee_par),
        }
      : null,
    documents: documents.map(d => ({
      id: Number(d.id),
      notionId: d.notion_id as string,
      titre: d.titre as string,
      type: d.type as string | null,
      nature: d.nature as string | null,
      statut: d.statut as string,
      origine: d.origine as string | null,
    })),
    enonces: enonces.map(enonceResume),
  };
}
