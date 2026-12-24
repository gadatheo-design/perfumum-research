/**
 * Lot R1, partie 3 : l'« atelier » de la page d'un article (administration seulement,
 * sourcesTed.entrees.passage). Lecture seule.
 *
 * Le passage d'une fiche de la bibliographie aux fiches du site, par les notes de Ted :
 *   article → les documents qui l'analysent (document_entree_liens)
 *           → les énoncés qui s'appuient sur lui, directement (enonce_entree_liens) ou par un de
 *             ces documents (enonce_document_liens), chacun avec ses ponts (rapprochements
 *             « Acceptée » V, « Candidate » P ; un rapprochement rejeté n'est pas un pont)
 *           → les fiches du site que ces ponts visent.
 * « Ce qui reste à relier » : les énoncés sans aucun pont accepté.
 */
import type { PoolConnection } from "mysql2/promise";
import { adresseDeCible, couperAffirmation, siglePont, typeDeLaVuePourCible } from "../../shared/enonces";
import { comparerNaturel } from "../../shared/ordreNaturel";

type Ligne = Record<string, any>;

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

export type VoieDeLEnonce = { par: "article" } | { par: "document"; id: number; titre: string };

export interface PontDuPassage {
  sigle: "V" | "P";
  champ: string;
  cibleType: string;
  cibleId: number | null;
  cibleLibelle: string | null;
  adresse: string | null;
}

export interface PassageDeLArticle {
  documents: Array<{ id: number; titre: string; type: string | null; statut: string; adresse: string }>;
  enonces: Array<{
    id: number;
    cle: string;
    statut: string;
    echelle: string | null;
    affirmation: string;
    par: VoieDeLEnonce[];
    ponts: PontDuPassage[];
  }>;
  fiches: Array<{ type: string; id: number; libelle: string | null; adresse: string | null; sigle: "V" | "P" }>;
  resteARelier: number[];
}

export async function passageDeLArticle(conn: PoolConnection, id: number): Promise<PassageDeLArticle> {
  const documents = (
    await lignes(
      conn,
      `SELECT d.id, d.titre, d.type, d.statut FROM document_entree_liens l JOIN documents_travail d ON d.id = l.document_id
        WHERE l.bibliography_entry_id = ? ORDER BY d.titre, d.id`,
      [id]
    )
  ).map(r => ({
    id: Number(r.id),
    titre: String(r.titre),
    type: (r.type ?? null) as string | null,
    statut: String(r.statut),
    adresse: `/admin/sources/documents?id=${Number(r.id)}`,
  }));

  // Les énoncés, et par où ils viennent.
  const voies = new Map<number, VoieDeLEnonce[]>();
  const ajouter = (enonce: number, voie: VoieDeLEnonce) => {
    if (!voies.has(enonce)) voies.set(enonce, []);
    voies.get(enonce)!.push(voie);
  };
  for (const r of await lignes(conn, "SELECT enonce_id FROM enonce_entree_liens WHERE bibliography_entry_id = ?", [id])) ajouter(Number(r.enonce_id), { par: "article" });
  if (documents.length) {
    const titres = new Map(documents.map(d => [d.id, d.titre]));
    for (const r of await lignes(conn, "SELECT enonce_id, document_id FROM enonce_document_liens WHERE document_id IN (?) ORDER BY document_id", [documents.map(d => d.id)]))
      ajouter(Number(r.enonce_id), { par: "document", id: Number(r.document_id), titre: titres.get(Number(r.document_id)) ?? "" });
  }
  const ids = [...voies.keys()];
  if (!ids.length) return { documents, enonces: [], fiches: [], resteARelier: [] };

  const ponts = new Map<number, PontDuPassage[]>();
  for (const r of await lignes(
    conn,
    `SELECT objet_id, champ, cible_type, cible_id, cible_libelle, statut FROM rapprochements_proposes
      WHERE objet_table = 'enonces' AND objet_id IN (?) AND statut IN ('Acceptée', 'Candidate')
      ORDER BY FIELD(statut, 'Acceptée', 'Candidate'), champ, id`,
    [ids]
  )) {
    const sigle = siglePont(r.statut);
    if (!sigle) continue;
    const enonce = Number(r.objet_id);
    if (!ponts.has(enonce)) ponts.set(enonce, []);
    const cibleId = r.cible_id === null || r.cible_id === undefined ? null : Number(r.cible_id);
    ponts.get(enonce)!.push({
      sigle,
      champ: String(r.champ),
      cibleType: String(r.cible_type),
      cibleId,
      cibleLibelle: (r.cible_libelle ?? null) as string | null,
      adresse: adresseDeCible(r.cible_type, cibleId),
    });
  }

  const enonces = (await lignes(conn, "SELECT id, cle, statut, echelle, assertion FROM enonces WHERE id IN (?)", [ids]))
    .map(r => ({
      id: Number(r.id),
      cle: String(r.cle),
      statut: String(r.statut),
      echelle: (r.echelle ?? null) as string | null,
      affirmation: couperAffirmation(r.assertion) ?? "",
      par: (voies.get(Number(r.id)) ?? []).sort((a, b) => (a.par === b.par ? 0 : a.par === "article" ? -1 : 1)),
      ponts: ponts.get(Number(r.id)) ?? [],
    }))
    .sort((a, b) => comparerNaturel(a.cle, b.cle) || a.id - b.id);

  // Les fiches du site que visent les ponts, chacune avec son sigle le plus fort.
  const fiches = new Map<string, PassageDeLArticle["fiches"][number]>();
  for (const e of enonces)
    for (const p of e.ponts) {
      const type = typeDeLaVuePourCible(p.cibleType);
      if (!type || p.cibleId === null) continue;
      const k = `${type}:${p.cibleId}`;
      const ex = fiches.get(k);
      if (!ex) fiches.set(k, { type, id: p.cibleId, libelle: p.cibleLibelle, adresse: p.adresse, sigle: p.sigle });
      else if (p.sigle === "V") ex.sigle = "V";
    }

  return {
    documents,
    enonces,
    fiches: [...fiches.values()].sort((a, b) => (a.sigle === b.sigle ? 0 : a.sigle === "V" ? -1 : 1) || comparerNaturel(a.libelle, b.libelle)),
    resteARelier: enonces.filter(e => !e.ponts.some(p => p.sigle === "V")).map(e => e.id),
  };
}
