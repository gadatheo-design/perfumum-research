/**
 * Lot L2, suite (décision de Ted, 11.12) : publier ou masquer une fiche de la
 * bibliographie créée par l'import des sources de Ted.
 *
 * Une fiche créée par l'import (entrees_notion.creee_par_import = 1) reste
 * hors des lectures publiques tant que entrees_notion.publique = 0
 * (server/db/fichesMasquees.ts). Une fiche existante, seulement reliée par
 * l'import, n'est jamais masquée et ne se publie pas ici.
 *
 * Tout changement archive d'abord la ligne d'entrees_notion (archive_valeurs),
 * puis note la date et l'auteur : publiee_le et publiee_par disent qui a
 * changé la publication en dernier, et quand (publiée ou masquée de nouveau).
 *
 * « Publier les fiches dont le DOI est vérifié » se fait en deux temps :
 *   - l'aperçu lit les DOI des fiches masquées par le client OpenAlex
 *     (server/_core/openalex.ts), par lots de 100, et les classe comme
 *     « Contrôler tous les DOI » du pilote (controlerUnDoi) : concordant, DOI
 *     d'un autre article, introuvable. Il n'écrit rien ;
 *   - « Appliquer » refait la lecture (le client garde les réponses en cache)
 *     et ne publie que les fiches concordantes : une liste venue de la page ne
 *     suffit jamais à publier.
 */
import type { PoolConnection } from "mysql2/promise";
import { getOpenAlexClient, normalizeDoi, type OpenAlexClient, type OpenAlexMeter, type OpenAlexWork } from "../_core/openalex";
import { controlerUnDoi, type VerdictDoi } from "../bibliographie/pilote";
import { sqlInt } from "../db/sqlInt";
import { archiverLigne } from "./import";

export const ORIGINE_PUBLICATION = "administration : publication des fiches";
/** Les champs lus auprès d'OpenAlex : ce que controlerUnDoi compare. */
export const CHAMPS_PUBLICATION = ["id", "doi", "title", "publication_year", "ids", "primary_location", "open_access"] as const;
export const TAILLE_LOT_DOI = 100;
/** Au plus tant d'appels à OpenAlex par aperçu : 30 lots de 100 DOI. */
export const MAX_APPELS_PUBLICATION = 30;

type Ligne = Record<string, any>;

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

export class FicheNonImportee extends Error {}

/**
 * Publie (publique = true) ou masque une fiche créée par l'import. Rend false
 * si la fiche n'a pas de ligne d'entrees_notion ; lève FicheNonImportee si
 * elle n'a pas été créée par l'import. Sans changement, n'écrit rien.
 */
/** La fiche a été réunie avec une fiche existante (DOI par le titre, « Relier à la fiche existante ») : elle reste masquée. */
export class FicheReunie extends Error {}

export async function publierFiche(conn: PoolConnection, id: number, publique: boolean, userId: number | null): Promise<boolean> {
  await conn.beginTransaction();
  try {
    const [n] = await lignes(
      conn,
      `SELECT n.id, n.creee_par_import, n.publique, n.rapprochee_par, n.a_regarder, b.entry_key FROM entrees_notion n
         JOIN bibliography_entries b ON b.id = n.bibliography_entry_id
        WHERE n.bibliography_entry_id = ? FOR UPDATE`,
      [id]
    );
    if (!n) {
      await conn.rollback();
      return false;
    }
    if (!Number(n.creee_par_import)) {
      await conn.rollback();
      throw new FicheNonImportee("Cette fiche existait avant l'import : elle n'est pas masquée, et ne se publie pas ici.");
    }
    if (publique && n.rapprochee_par === "réunie") {
      await conn.rollback();
      throw new FicheReunie(`Cette fiche a été réunie avec une fiche existante : la publier remettrait l'article en double. ${n.a_regarder ?? ""}`.trim());
    }
    if (Boolean(Number(n.publique)) !== publique) {
      await archiverLigne(
        conn,
        "entrees_notion",
        Number(n.id),
        `${publique ? "publication" : "masquage"} de la fiche${userId ? ` (compte ${userId})` : ""}`,
        ORIGINE_PUBLICATION,
        null,
        n.entry_key as string
      );
      await conn.query("UPDATE entrees_notion SET publique = ?, publiee_le = NOW(), publiee_par = ? WHERE id = ?", [publique ? 1 : 0, userId, n.id]);
    }
    await conn.commit();
    return true;
  } catch (error) {
    await conn.rollback().catch(() => undefined);
    throw error;
  }
}

// ── Liste des fiches créées par l'import ─────────────────────────────────────

export type FiltresImportees = {
  visibilite?: "masquees" | "publiees";
  /** « verifie » : OpenAlex a reconnu le DOI dans le paquet (titre_openalex rempli). */
  doi?: "verifie" | "non_verifie";
  q?: string;
  limite?: number;
  decalage?: number;
};

const DOI_VERIFIE = "(b.doi IS NOT NULL AND b.doi <> '' AND n.titre_openalex IS NOT NULL AND n.titre_openalex <> '')";

export async function listeImportees(conn: PoolConnection, f: FiltresImportees) {
  const conditions = ["n.creee_par_import = 1"];
  const params: unknown[] = [];
  if (f.visibilite === "masquees") conditions.push("n.publique = 0");
  if (f.visibilite === "publiees") conditions.push("n.publique = 1");
  if (f.doi === "verifie") conditions.push(DOI_VERIFIE);
  if (f.doi === "non_verifie") conditions.push(`NOT ${DOI_VERIFIE}`);
  if (f.q) {
    conditions.push("(b.title LIKE ? OR b.entry_key LIKE ? OR b.doi LIKE ? OR n.cle_paquet = ?)");
    params.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`, f.q);
  }
  const from = `FROM entrees_notion n JOIN bibliography_entries b ON b.id = n.bibliography_entry_id WHERE ${conditions.join(" AND ")}`;
  const limite = sqlInt(f.limite ?? 100, { min: 1, max: 500 });
  const decalage = sqlInt(f.decalage ?? 0, { min: 0, max: 1_000_000 });
  const [{ total, masquees }] = await lignes(conn, `SELECT COUNT(*) AS total, COALESCE(SUM(n.publique = 0), 0) AS masquees ${from}`, params);
  const rows = await lignes(
    conn,
    `SELECT b.id, b.entry_key, b.title, b.authors, b.year, b.doi, n.cle_paquet, n.publique, n.publiee_le, n.publiee_par,
            n.titre_openalex, n.statut_doi, ${DOI_VERIFIE} AS doi_verifie
       ${from}
      ORDER BY n.publique, b.title, b.id LIMIT ${limite} OFFSET ${decalage}`,
    params
  );
  return {
    total: Number(total),
    masquees: Number(masquees),
    lignes: rows.map(r => ({
      id: Number(r.id),
      entryKey: r.entry_key as string,
      titre: r.title as string,
      auteurs: r.authors as string | null,
      annee: r.year == null ? null : Number(r.year),
      doi: r.doi as string | null,
      clePaquet: r.cle_paquet as string | null,
      publiee: Boolean(Number(r.publique)),
      masquee: !Number(r.publique),
      publieeLe: r.publiee_le as Date | null,
      publieePar: r.publiee_par == null ? null : Number(r.publiee_par),
      doiVerifie: Boolean(Number(r.doi_verifie)),
      statutDoi: r.statut_doi as string | null,
    })),
  };
}

// ── Publier les fiches dont le DOI est vérifié ───────────────────────────────

export type LignePublication = {
  id: number;
  entryKey: string;
  titre: string;
  annee: number | null;
  doi: string;
  verdict: VerdictDoi | "DOI illisible" | "non lu";
  titreOpenAlex: string;
  anneeOpenAlex: number | null;
  ecartAnnee: number | null;
};

export type ApercuPublication = {
  lignes: LignePublication[];
  comptes: { fiches: number; concordant: number; autre_article: number; introuvable: number; illisible: number; non_lu: number };
  appelsOpenAlex: number;
  coutOpenAlexUsd: number;
  note: string;
};

type OptionsPublication = {
  /** Limiter à ces fiches (la page passe celles de l'aperçu) ; sinon toutes les fiches masquées qui ont un DOI. */
  ids?: number[];
  openalex?: Pick<OpenAlexClient, "getWorksByDoi">;
  maxAppels?: number;
};

/** Les fiches créées par l'import, encore masquées, qui ont un DOI. */
async function fichesMasqueesAvecDoi(conn: PoolConnection, ids?: number[]) {
  if (ids && !ids.length) return [];
  return lignes(
    conn,
    `SELECT b.id, b.entry_key, b.title, b.year, b.doi FROM entrees_notion n
       JOIN bibliography_entries b ON b.id = n.bibliography_entry_id
      WHERE n.creee_par_import = 1 AND n.publique = 0 AND b.doi IS NOT NULL AND b.doi <> ''
        ${ids ? "AND b.id IN (?)" : ""}
      ORDER BY b.id`,
    ids ? [ids] : []
  );
}

/** Lit les DOI et classe chaque fiche. N'ÉCRIT RIEN. */
export async function apercuPublicationParDoi(conn: PoolConnection, options: OptionsPublication = {}): Promise<ApercuPublication> {
  const openalex = options.openalex ?? getOpenAlexClient();
  const meter: OpenAlexMeter = { calls: 0, costUsd: 0, maxCalls: options.maxAppels ?? MAX_APPELS_PUBLICATION };
  const fiches = (await fichesMasqueesAvecDoi(conn, options.ids)).map(r => ({
    id: Number(r.id),
    entryKey: r.entry_key as string,
    titre: (r.title as string) ?? "",
    annee: r.year == null ? null : Number(r.year),
    doiEcrit: r.doi as string,
    doi: normalizeDoi(r.doi as string),
  }));
  const parDoi = new Map<string, typeof fiches>();
  for (const f of fiches) if (f.doi) parDoi.set(f.doi, [...(parDoi.get(f.doi) ?? []), f]);

  const lus = new Map<string, OpenAlexWork | null>();
  const dois = [...parDoi.keys()];
  let note = "";
  for (let i = 0; i < dois.length; i += TAILLE_LOT_DOI) {
    const lot = dois.slice(i, i + TAILLE_LOT_DOI);
    try {
      const { works } = await openalex.getWorksByDoi(lot, { access: "reserved", meter, select: CHAMPS_PUBLICATION });
      for (const doi of lot) lus.set(doi, works.get(doi) ?? null);
    } catch (cause) {
      note = `Lecture interrompue après ${i} DOI : ${(cause instanceof Error ? cause.message : "OpenAlex ne répond pas").replace(/\.+$/, "")}. Les fiches non lues ne sont pas publiées.`;
      break;
    }
  }

  const comptes = { fiches: fiches.length, concordant: 0, autre_article: 0, introuvable: 0, illisible: 0, non_lu: 0 };
  const resultat: LignePublication[] = fiches.map(f => {
    const base = { id: f.id, entryKey: f.entryKey, titre: f.titre, annee: f.annee, doi: f.doi ?? f.doiEcrit, titreOpenAlex: "", anneeOpenAlex: null, ecartAnnee: null };
    if (!f.doi) {
      comptes.illisible += 1;
      return { ...base, verdict: "DOI illisible" as const };
    }
    if (!lus.has(f.doi)) {
      comptes.non_lu += 1;
      return { ...base, verdict: "non lu" as const };
    }
    const v = controlerUnDoi({ titre: f.titre, annee: f.annee }, lus.get(f.doi));
    if (v.verdict === "concordant") comptes.concordant += 1;
    else if (v.verdict === "introuvable") comptes.introuvable += 1;
    else comptes.autre_article += 1;
    return { ...base, verdict: v.verdict, titreOpenAlex: v.titreOpenAlex, anneeOpenAlex: v.anneeOpenAlex, ecartAnnee: v.ecartAnnee };
  });
  return { lignes: resultat, comptes, appelsOpenAlex: meter.calls, coutOpenAlexUsd: meter.costUsd, note };
}

export type ResultatPublication = ApercuPublication & { publiees: number[] };

/** Refait l'aperçu, puis publie les seules fiches concordantes. */
export async function appliquerPublicationParDoi(
  conn: PoolConnection,
  options: OptionsPublication & { userId: number | null }
): Promise<ResultatPublication> {
  const apercu = await apercuPublicationParDoi(conn, options);
  const publiees: number[] = [];
  for (const ligne of apercu.lignes) {
    if (ligne.verdict !== "concordant") continue;
    await publierFiche(conn, ligne.id, true, options.userId);
    publiees.push(ligne.id);
  }
  return { ...apercu, publiees };
}
