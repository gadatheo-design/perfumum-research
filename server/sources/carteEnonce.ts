/**
 * Lot R1, partie 2 : la carte d'un énoncé des notes de Ted (administration seulement,
 * sourcesTed.enonces.carte). Lecture seule.
 *
 * Elle rend l'énoncé (toutes les colonnes d'enonces sauf import_id), ses appuis (fiches de la
 * bibliographie et documents de travail), ses ponts (rapprochements proposés vers une fiche du
 * site) et ses voisins, calculés (D) et jamais enregistrés : même sujet écrit, même objet relié.
 */
import type { PoolConnection } from "mysql2/promise";
import { fichesMasquees } from "../db/fichesMasquees";
import { lireFichesVisees } from "../db/fichesVisees";
import { lireNoms } from "../db/relationsVoisines";
import { sqlInt } from "../db/sqlInt";
import { adresseDe } from "../../shared/relations";
import {
  adresseDeCible,
  couperAffirmation,
  enCamel,
  normaliserSujet,
  siglePont,
  typeDeLaVuePourCible,
  VOISINS_MAX,
  type CarteDEnonce,
  type FicheLieeALEnonce,
  type VoisinDEnonce,
} from "../../shared/enonces";

type Ligne = Record<string, any>;

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

const nombre = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

/** La colonne JSON des étiquettes : déjà décodée par le pilote ; du texte sur une vieille base. */
function etiquettes(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string") {
    try {
      const t = JSON.parse(v);
      return Array.isArray(t) ? t.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** L'énoncé, toutes colonnes sauf import_id, en noms de champs (camelCase). */
function enonceDeLaLigne(e: Ligne): CarteDEnonce["enonce"] {
  const sortie: Record<string, unknown> = {};
  for (const [colonne, valeur] of Object.entries(e)) {
    if (colonne === "import_id") continue;
    sortie[enCamel(colonne)] = valeur;
  }
  sortie.id = Number(e.id);
  sortie.etiquettes = etiquettes(e.etiquettes);
  sortie.sujetRefId = nombre(e.sujet_ref_id);
  sortie.objetRefId = nombre(e.objet_ref_id);
  return sortie as CarteDEnonce["enonce"];
}

const voisin = (r: Ligne): VoisinDEnonce => ({
  id: Number(r.id),
  cle: String(r.cle),
  statut: String(r.statut),
  echelle: (r.echelle ?? null) as string | null,
  affirmation: couperAffirmation(r.assertion) ?? "",
});

async function lireVoisins(conn: PoolConnection, ids: number[]): Promise<VoisinDEnonce[]> {
  if (!ids.length) return [];
  const rows = await lignes(conn, "SELECT id, cle, statut, echelle, assertion FROM enonces WHERE id IN (?)", [ids]);
  const parId = new Map(rows.map(r => [Number(r.id), voisin(r)]));
  return ids.map(id => parId.get(id)).filter((v): v is VoisinDEnonce => Boolean(v));
}

/** La carte d'un énoncé, ou null s'il n'existe pas. */
export async function carteEnonce(conn: PoolConnection, id: number): Promise<CarteDEnonce | null> {
  const [e] = await lignes(conn, "SELECT e.*, DATE_FORMAT(e.date_verification, '%Y-%m-%d') AS date_verification FROM enonces e WHERE e.id = ?", [id]);
  if (!e) return null;
  const enonce = enonceDeLaLigne(e);

  // Le sujet et l'objet reliés à une fiche du site (par l'acceptation d'un rapprochement).
  const lies: Array<{ cote: "sujet" | "objet"; type: string; id: number }> = [];
  for (const cote of ["sujet", "objet"] as const) {
    const type = typeDeLaVuePourCible(e[`${cote}_type`]);
    const ref = nombre(e[`${cote}_ref_id`]);
    if (type && ref !== null) lies.push({ cote, type, id: ref });
  }
  const aNommer = new Map<string, Set<number>>();
  for (const l of lies) {
    if (!aNommer.has(l.type)) aNommer.set(l.type, new Set());
    aNommer.get(l.type)!.add(l.id);
  }
  const noms = await lireNoms(conn, true, aNommer);
  const fiche = (cote: "sujet" | "objet"): FicheLieeALEnonce | null => {
    const l = lies.find(x => x.cote === cote);
    return l ? { type: l.type, id: l.id, nom: noms.get(`${l.type}:${l.id}`) ?? null, adresse: adresseDe(l.type, l.id) } : null;
  };

  // Ses appuis.
  const masquees = await fichesMasquees();
  const articles = (
    await lignes(
      conn,
      `SELECT be.id, be.title, be.year FROM enonce_entree_liens l JOIN bibliography_entries be ON be.id = l.bibliography_entry_id
        WHERE l.enonce_id = ? ORDER BY be.year IS NULL, be.year DESC, be.id`,
      [id]
    )
  ).map(r => ({
    id: Number(r.id),
    titre: String(r.title ?? ""),
    annee: nombre(r.year),
    adresse: `/articles/${Number(r.id)}`,
    masquee: masquees.has(Number(r.id)),
  }));
  const documents = (
    await lignes(
      conn,
      `SELECT d.id, d.titre, d.type, d.statut FROM enonce_document_liens l JOIN documents_travail d ON d.id = l.document_id
        WHERE l.enonce_id = ? ORDER BY d.titre, d.id`,
      [id]
    )
  ).map(r => ({
    id: Number(r.id),
    titre: String(r.titre),
    type: (r.type ?? null) as string | null,
    statut: String(r.statut),
    adresse: `/admin/sources/documents?id=${Number(r.id)}`,
  }));

  // Ses ponts : les rapprochements proposés depuis cet énoncé.
  const ponts = (
    await lignes(
      conn,
      `SELECT id, champ, cible_type, cible_id, cible_libelle, methode, statut FROM rapprochements_proposes
        WHERE objet_table = 'enonces' AND objet_id = ?
        ORDER BY FIELD(statut, 'Acceptée', 'Candidate', 'Rejetée'), champ, id`,
      [id]
    )
  ).map(r => {
    const sigle = siglePont(r.statut);
    return {
      id: Number(r.id),
      champ: String(r.champ),
      cibleType: String(r.cible_type),
      cibleId: nombre(r.cible_id),
      cibleLibelle: (r.cible_libelle ?? null) as string | null,
      methode: String(r.methode),
      statut: String(r.statut),
      sigle,
      // Un pont rejeté ne mène nulle part.
      adresse: sigle ? adresseDeCible(r.cible_type, nombre(r.cible_id)) : null,
    };
  });

  const visee = await lireFichesVisees(conn, ponts);

  // Ses voisins, calculés (D) : même sujet écrit, après normalisation.
  const sujet = normaliserSujet(e.sujet);
  let idsMemeSujet: number[] = [];
  if (sujet) {
    const candidats = await lignes(conn, "SELECT id, sujet FROM enonces WHERE sujet IS NOT NULL AND id <> ? ORDER BY id", [id]);
    idsMemeSujet = candidats.filter(r => normaliserSujet(r.sujet) === sujet).map(r => Number(r.id));
  }
  // … et même objet relié (même type, même fiche).
  let idsMemeObjet: number[] = [];
  let totalMemeObjet = 0;
  if (e.objet_type && e.objet_ref_id !== null && e.objet_ref_id !== undefined) {
    const [compte] = await lignes(conn, "SELECT COUNT(*) AS n FROM enonces WHERE objet_type = ? AND objet_ref_id = ? AND id <> ?", [
      e.objet_type,
      e.objet_ref_id,
      id,
    ]);
    totalMemeObjet = Number(compte?.n ?? 0);
    idsMemeObjet = (
      await lignes(conn, `SELECT id FROM enonces WHERE objet_type = ? AND objet_ref_id = ? AND id <> ? ORDER BY id LIMIT ${sqlInt(VOISINS_MAX, { min: 1, max: VOISINS_MAX })}`, [
        e.objet_type,
        e.objet_ref_id,
        id,
      ])
    ).map(r => Number(r.id));
  }

  return {
    enonce,
    sujetLie: fiche("sujet"),
    objetLie: fiche("objet"),
    articles,
    documents,
    ponts: ponts.map(p => ({ ...p, fiche: visee(p) })),
    voisins: {
      provenance: "D",
      memeSujet: { total: idsMemeSujet.length, enonces: await lireVoisins(conn, idsMemeSujet.slice(0, VOISINS_MAX)) },
      memeObjet: { total: totalMemeObjet, enonces: await lireVoisins(conn, idsMemeObjet) },
    },
  };
}
