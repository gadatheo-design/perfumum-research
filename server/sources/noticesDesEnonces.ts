/**
 * Lot S1 : la notice d'un article, d'après son DOI ou son PMID, créée depuis OpenAlex s'il le faut.
 *
 * Même client, mêmes champs et même écriture que le lot L3 (ficheDepuisOpenAlex) : une notice
 * publique, avec sa provenance dans litterature_fiches (méthode « S ») et un lot « notice » au
 * journal. Une notice qui porte déjà le DOI est rendue telle quelle, jamais réécrite.
 */
import type { PoolConnection } from "mysql2/promise";
import { getOpenAlexClient, normalizeDoi, type OpenAlexClient, type OpenAlexMeter, type OpenAlexWork } from "../_core/openalex";
import { CHAMPS_FICHE, creerLot, finirLot, Journal, texte } from "../litterature/commun";
import { ficheDepuisOpenAlex, indexDesFiches } from "../litterature/fiches";

export class NoticeIntrouvable extends Error {}

/** « pmid:123 » (la clé d'une proposition sans DOI) → « 123 ». */
export const pmidDeLaCle = (cle: string): string | null => /^pmid:(\d{1,9})$/.exec(cle)?.[1] ?? null;

/** L'article d'un PMID dans OpenAlex : une demande par PMID. */
export async function articleDuPmid(pmid: string, meter: OpenAlexMeter, openalex: Pick<OpenAlexClient, "get"> = getOpenAlexClient()): Promise<OpenAlexWork | null> {
  const r = await openalex.get<OpenAlexWork | null>(
    `/works/pmid:${pmid}`,
    { select: CHAMPS_FICHE.join(",") },
    { access: "reserved", ttl: "doi", notFoundAsNull: true, meter }
  );
  return r.data;
}

/** La notice de cet article (cle : un DOI, ou « pmid:<n> »). L'appel à OpenAlex se fait hors de toute transaction. */
export async function noticeDeLArticle(
  conn: PoolConnection,
  cle: string,
  userId: number | null,
  openalex: OpenAlexClient = getOpenAlexClient()
): Promise<{ id: number; creee: boolean; titre: string }> {
  const titreDe = async (id: number) => {
    const [rows] = await conn.query("SELECT title FROM bibliography_entries WHERE id = ?", [id]);
    return texte((rows as Array<{ title: unknown }>)[0]?.title);
  };
  const doi = normalizeDoi(cle);
  const pmid = pmidDeLaCle(cle);
  if (!doi && !pmid) throw new NoticeIntrouvable(`« ${cle} » n'est ni un DOI ni un PMID.`);
  const index = await indexDesFiches(conn);
  const existante = doi ? index.parDoi.get(doi) : undefined;
  if (existante !== undefined) return { id: existante, creee: false, titre: await titreDe(existante) };

  const meter: OpenAlexMeter = { calls: 0, costUsd: 0 };
  const work = doi ? (await openalex.getWorkByDoi(doi, { access: "reserved", select: CHAMPS_FICHE, meter })).data : await articleDuPmid(pmid!, meter, openalex);
  if (!work) throw new NoticeIntrouvable(`OpenAlex ne connaît pas ${doi ?? `le PMID ${pmid}`}.`);

  await conn.beginTransaction();
  try {
    const lotId = await creerLot(conn, { nature: "notice", methode: "S", userId, note: "Lot S1 : notice créée pour un énoncé" });
    const journal = new Journal(conn, lotId);
    const fiche = await ficheDepuisOpenAlex(conn, work, { methode: "S", lotId, userId, index, journal, date: new Date().toISOString().slice(0, 10) });
    if (!fiche) throw new NoticeIntrouvable(`OpenAlex ne donne pas de titre pour ${doi ?? `le PMID ${pmid}`}.`);
    await journal.vider();
    await finirLot(conn, lotId, { etat: "fini", comptes: { notices: fiche.creee ? 1 : 0 }, coutUsd: meter.costUsd, appels: meter.calls });
    await conn.commit();
    return { ...fiche, titre: await titreDe(fiche.id) };
  } catch (erreur) {
    await conn.rollback();
    throw erreur;
  }
}
