/**
 * Lot S1 : proposer à un énoncé les articles que cite le texte de ses sources.
 *
 * Le texte (enonces.sources_texte) est lu ici, jamais recopié : ni dans une proposition, ni dans un
 * journal, ni dans la réponse. Seuls en sortent les DOI et les PMID (identifiantsDArticles.ts). Un
 * PMID se résout par OpenAlex, une demande par PMID, dans le budget du jour du lot L3 ; à budget
 * épuisé, les PMID restants attendent la prochaine passe.
 *
 * Une proposition (« Candidate », champ « appui », cible « Article ») vise la notice qui porte ce
 * DOI ; sans notice, elle garde le DOI, et l'accepter crée la notice (rapprochements.ts). Un article
 * déjà relié à l'énoncé, ou déjà proposé, n'est pas proposé de nouveau.
 */
import type { PoolConnection } from "mysql2/promise";
import { getOpenAlexClient, normalizeDoi, type OpenAlexClient, type OpenAlexMeter } from "../_core/openalex";
import { creerLot, finirLot, lireReglages, texte } from "../litterature/commun";
import { depenseDuJour } from "../litterature/file";
import { indexDesFiches } from "../litterature/fiches";
import { fichesMasquees } from "../db/fichesMasquees";
import { extraireIdentifiants } from "./identifiantsDArticles";
import { articleDuPmid } from "./noticesDesEnonces";
import { insererProposition } from "./rapprochements";

export const METHODE_SOURCES = "texte des sources";

export interface RapportDesArticles {
  /** Énoncés dont le texte des sources porte au moins un identifiant. */
  enonces: number;
  dois: number;
  pmids: number;
  nouvelles: number;
  /** Parmi elles, celles qui visent une notice déjà en base ; les autres gardent leur DOI. */
  versUneNotice: number;
  dejaProposees: number;
  dejaRelies: number;
  pmidsInconnus: string[];
  /** PMID non demandés, faute de budget. */
  pmidsEnAttente: number;
}

export async function proposerArticlesDesSources(conn: PoolConnection, userId: number | null, openalex: OpenAlexClient = getOpenAlexClient()): Promise<RapportDesArticles> {
  const lire = async (sql: string) => {
    const [rows] = await conn.query(sql);
    return rows as Array<Record<string, unknown>>;
  };
  const enonces = (await lire("SELECT id, sources_texte FROM enonces WHERE statut <> 'Rejetée' AND sources_texte IS NOT NULL ORDER BY id"))
    .map(e => ({ id: Number(e.id), ...extraireIdentifiants(e.sources_texte as string) }))
    .filter(e => e.dois.length || e.pmids.length);
  const { parDoi } = await indexDesFiches(conn);
  const notices = new Map((await lire("SELECT id, title, pmid FROM bibliography_entries")).map(b => [Number(b.id), b]));
  const parPmid = new Map([...notices].flatMap(([id, b]) => (texte(b.pmid) ? [[texte(b.pmid), id] as const] : [])));
  const relies = new Set((await lire("SELECT enonce_id, bibliography_entry_id FROM enonce_entree_liens")).map(l => `${l.enonce_id}:${l.bibliography_entry_id}`));
  const deja = await lire("SELECT objet_id, cible_cle, indice FROM rapprochements_proposes WHERE objet_table = 'enonces' AND cible_type = 'Article'");
  // Une proposition née d'un PMID le garde dans son indice : une seconde passe ne le redemande pas.
  const pmidsProposes = new Set(deja.flatMap(d => [...texte(d.indice).matchAll(/PMID (\d+)/g)].map(m => `${d.objet_id}:${m[1]}`)));
  const masquees = await fichesMasquees();

  const rapport: RapportDesArticles = {
    enonces: enonces.length,
    dois: new Set(enonces.flatMap(e => e.dois)).size,
    pmids: new Set(enonces.flatMap(e => e.pmids)).size,
    nouvelles: 0,
    versUneNotice: 0,
    dejaProposees: 0,
    dejaRelies: 0,
    pmidsInconnus: [],
    pmidsEnAttente: 0,
  };

  // Les PMID à demander : ni ceux d'une notice, ni ceux déjà proposés à chacun de leurs énoncés.
  const aDemander = [...new Set(enonces.flatMap(e => e.pmids.filter(p => !parPmid.has(p) && !pmidsProposes.has(`${e.id}:${p}`))))];
  type Article = { cle: string; id: number | null; titre: string };
  const articles = new Map<string, Article>();
  if (aDemander.length) {
    const budget = (await lireReglages(conn)).budgetJourUsd;
    const depense = await depenseDuJour();
    const meter: OpenAlexMeter = { calls: 0, costUsd: 0 };
    const lotId = await creerLot(conn, { nature: "sources", methode: "S", userId, note: "Lot S1 : PMID lus dans les sources des énoncés" });
    try {
      for (const [rang, pmid] of aDemander.entries()) {
        if (depense + meter.costUsd >= budget) {
          rapport.pmidsEnAttente = aDemander.length - rang;
          break;
        }
        const work = await articleDuPmid(pmid, meter, openalex);
        if (!work) {
          rapport.pmidsInconnus.push(pmid);
          continue;
        }
        const doi = normalizeDoi(work.doi ?? work.ids?.doi ?? null);
        articles.set(pmid, { cle: doi ?? `pmid:${pmid}`, id: doi ? (parDoi.get(doi) ?? null) : null, titre: texte(work.title ?? work.display_name) });
      }
      await finirLot(conn, lotId, { etat: "fini", comptes: { pmids: aDemander.length }, coutUsd: meter.costUsd, appels: meter.calls });
    } catch (erreur) {
      await finirLot(conn, lotId, { etat: "échec", coutUsd: meter.costUsd, appels: meter.calls });
      throw erreur;
    }
  }

  for (const e of enonces) {
    const trouves = new Map<string, Article & { indice: string }>();
    for (const doi of e.dois) trouves.set(doi, { cle: doi, id: parDoi.get(doi) ?? null, titre: "", indice: `DOI ${doi}` });
    for (const pmid of e.pmids) {
      if (pmidsProposes.has(`${e.id}:${pmid}`)) {
        rapport.dejaProposees++;
        continue;
      }
      const notice = parPmid.get(pmid);
      const article = notice !== undefined ? { cle: normalizeDoi([...parDoi].find(([, id]) => id === notice)?.[0]) ?? `pmid:${pmid}`, id: notice, titre: "" } : articles.get(pmid);
      if (!article) continue;
      const memeDoi = trouves.get(article.cle);
      trouves.set(article.cle, { ...article, indice: memeDoi ? `${memeDoi.indice}, PMID ${pmid}` : `PMID ${pmid}` });
    }
    for (const a of trouves.values()) {
      if (a.id !== null && relies.has(`${e.id}:${a.id}`)) {
        rapport.dejaRelies++;
        continue;
      }
      const libelle = a.id !== null ? texte(notices.get(a.id)?.title) : a.titre || a.cle;
      const nouvelle = await insererProposition(conn, {
        enonceId: e.id,
        champ: "appui",
        cible: { type: "Article", table: "bibliography_entries", id: a.id, libelle },
        cle: a.cle,
        methode: METHODE_SOURCES,
        indice: a.id === null ? `${a.indice} ; aucune notice : l'accepter la crée` : masquees.has(a.id) ? `${a.indice} ; notice masquée` : a.indice,
      });
      if (!nouvelle) rapport.dejaProposees++;
      else {
        rapport.nouvelles++;
        if (a.id !== null) rapport.versUneNotice++;
      }
    }
  }
  return rapport;
}
