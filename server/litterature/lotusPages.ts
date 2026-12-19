/**
 * Lot L4, point 1 : lire un taxon de LOTUS par pages.
 *
 * Le 14.12, les gros taxons (Cannabis sativa, Juniperus communis, Salvia officinalis…) finissaient
 * « en erreur » : délai dépassé, « SPARQL HTTP 502 », ou JSON coupé vers 237 Ko quand Wikidata
 * dépasse son délai en cours d'envoi. Deux remèdes :
 * - la requête (lotusQueryForTaxonPage) ne passe plus de référence non liée au service des
 *   articles — c'était la cause de ces délais (voir SANS_REFERENCE) ;
 * - la lecture se fait par pages rangées (500 lignes), jusqu'à une page incomplète ou au plafond
 *   par plante. Une page en panne est réessayée une fois, puis redécoupée (250, 125) ; ce n'est
 *   qu'au-dessous de 125 que la plante est déclarée en erreur, avec le message de la dernière panne.
 *
 * Le délai, le débit (429, 503) et le réseau sont déjà réessayés par le client SPARQL
 * (sparqlQuery) : une page en délai dépassé est donc aussitôt redécoupée. Un 5xx, un JSON
 * illisible ou une réponse interrompue (« terminated ») ne le sont pas : la page est réessayée une
 * fois. Une erreur 4xx dit que la requête elle-même est fausse : ni nouvel essai, ni découpe.
 */
import { lotusQueryForTaxonPage, type Binding } from "../bibliographie/lotus";

/** Lignes par page. */
export const TAILLE_PAGE_LOTUS = 500;
/** Une page ne se redécoupe pas au-dessous de cette taille. */
export const TAILLE_PAGE_MIN_LOTUS = 125;
/** Délai d'une requête : juste sous la limite du service de Wikidata (60 s). */
export const DELAI_SPARQL_LOTUS_MS = 55_000;

export type OptionsPages = {
  lireSparql: (requete: string) => Promise<Binding[]>;
  /** Lignes par page (TAILLE_PAGE_LOTUS). */
  taille?: number;
  /** Lignes au plus pour la plante. */
  plafond?: number;
  tailleMin?: number;
  /** Pause entre deux requêtes de la même plante. */
  pauseMs?: number;
  sleep?: (ms: number) => Promise<void>;
};

export type LecturePages = { bindings: Binding[]; requetes: number; redecoupages: number };

const dormir = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Le client SPARQL a déjà réessayé ces erreurs-là. */
const dejaReessayee = (err: unknown) => /timed out|rate limited/i.test(message(err));

/** La requête est fausse : la redécouper n'y changerait rien. */
const definitive = (err: unknown) => /SPARQL HTTP 4\d\d\b|Identifiant Wikidata invalide|Page invalide/.test(message(err));

export async function lireTaxonParPages(qid: string, opts: OptionsPages): Promise<LecturePages> {
  const taille = Math.max(1, Math.trunc(opts.taille ?? TAILLE_PAGE_LOTUS));
  const plafond = Math.max(1, Math.trunc(opts.plafond ?? 3_000));
  const tailleMin = Math.max(1, Math.trunc(opts.tailleMin ?? Math.min(TAILLE_PAGE_MIN_LOTUS, taille)));
  const pause = opts.pauseMs ?? 2_000;
  const sleep = opts.sleep ?? dormir;
  let requetes = 0;
  let redecoupages = 0;

  const demander = async (offset: number, limit: number) => {
    if (requetes > 0 && pause > 0) await sleep(pause);
    requetes++;
    return opts.lireSparql(lotusQueryForTaxonPage(qid, { offset, limit }));
  };

  /** Les lignes [offset, offset + n) : la page, réessayée, puis redécoupée en deux. */
  const plage = async (offset: number, n: number): Promise<Binding[]> => {
    let derniere: unknown;
    for (let essai = 0; essai < 2; essai++) {
      try {
        return await demander(offset, n);
      } catch (err) {
        if (definitive(err)) throw err;
        derniere = err;
        if (dejaReessayee(err)) break;
      }
    }
    const moitie = Math.ceil(n / 2);
    if (n <= tailleMin || moitie < tailleMin) {
      throw new Error(`${message(derniere)} — LOTUS ${qid} : page ${offset}–${offset + n} redécoupée jusqu'à ${n} lignes, ${requetes} requêtes`);
    }
    redecoupages++;
    const premiere = await plage(offset, moitie);
    // Une moitié incomplète : la liste s'arrête là.
    if (premiere.length < moitie) return premiere;
    return [...premiere, ...(await plage(offset + moitie, n - moitie))];
  };

  const bindings: Binding[] = [];
  for (let offset = 0; offset < plafond; ) {
    const n = Math.min(taille, plafond - offset);
    const page = await plage(offset, n);
    bindings.push(...page);
    // Une ligne de la sous-requête peut donner plusieurs lignes (plusieurs DOI) : une page pleine
    // en rend au moins n ; moins, c'est la dernière.
    if (page.length < n) break;
    offset += n;
  }
  return { bindings, requetes, redecoupages };
}
