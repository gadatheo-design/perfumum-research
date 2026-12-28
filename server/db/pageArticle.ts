/**
 * Lot R1, partie 3 : la page d'un article (articles.page), une fiche de bibliography_entries.
 * Lecture seule.
 *
 * Elle rend :
 *   - la fiche (type, titre, auteurs, année, revue, DOI, adresse http(s), QID Wikidata) ; le
 *     résumé et un extrait d'une phrase seulement sous licence libre, lue sur un lien de
 *     litterature_liens de cette fiche (règle du lot L3) ;
 *   - « Ce qu'il apporte » : couples rapportés et plantes, fiches dont il traite par type et par
 *     sigle, axes, citations ;
 *   - la composition rapportée : ses couples (méthode A, statut automatique ou validé), groupés
 *     par plante, 500 au plus par page ;
 *   - ses axes ;
 *   - les autres articles qui rapportent les mêmes couples, calculés (D), 10 au plus.
 *
 * Pour un visiteur : ni plante masquée (ni montrée ni comptée), ni fiche masquée, ni lien P ou N.
 * La fiche masquée elle-même répond NOT_FOUND (server/routers/articles.ts).
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { axesDUnArticle } from "./axesDUnArticle";
import { comparerNaturel } from "../../shared/ordreNaturel";
import { sqlInt } from "./sqlInt";
import { normalizeDoi } from "../_core/openalex";
import { LONGUEUR_MAX_RESUME, licenceLibre, unePhrase } from "../litterature/affichage";
import { RANG_DE_PROVENANCE, lireProvenance, type Provenance } from "../../shared/provenance";
import { TYPES_DE_LA_VUE } from "../../shared/pourquoi";
import {
  AUTRES_ARTICLES_MAX,
  COUPLES_PAR_PAGE,
  adresseSure,
  grouperCouplesParPlante,
  pageDeComposition,
  rangerAutresArticles,
  type CoupleDeLArticle,
  type GroupeDePlante,
} from "../../shared/articles";

type Ligne = Record<string, any>;

/** Le type de la vue relations pour un entity_type de bibliography_entity_links (même règle que la vue). */
const TYPE_DE_L_ENTITE: Record<string, string> = {
  molecule: "molécule",
  plant: "plante",
  recette: "recette",
  raw_material: "matière",
  variety: "variété",
  terroir: "terroir",
  region: "région",
  accord: "accord",
  civilization: "civilisation",
};

const PUBLICS = "('automatique', 'validé')";

export interface OptionsPageArticle {
  id: number;
  admin: boolean;
  plantesMasquees: Set<number>;
  fichesMasquees: Set<number>;
  offset: number;
  limit: number;
}

export interface PageDArticle {
  fiche: {
    id: number;
    type: string | null;
    titre: string;
    auteurs: string | null;
    annee: number | null;
    revue: string | null;
    doi: string | null;
    adresse: string | null;
    wikidataQid: string | null;
    resume: string | null;
    extrait: string | null;
    licence: string | null;
    masquee?: boolean;
    adresseAdmin?: string;
  };
  apporte: {
    couples: number;
    plantes: number;
    traite: Array<{ type: string; sigle: Provenance; nombre: number }>;
    axes: number;
    citations: { cite: number; citePar: number };
  };
  aucunLien: boolean;
  composition: { total: number; offset: number; nextOffset: number | null; groupes: GroupeDePlante[] };
  axes: Array<{ id: number; code: string; nom: string; adresse: string }>;
  autres: {
    provenance: "D";
    total: number;
    articles: Array<{ id: number; titre: string; annee: number | null; revue: string | null; adresse: string; communs: number }>;
  };
}

const texte = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
const nombre = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  try {
    const [rows] = await conn.query(sql, params);
    return Array.isArray(rows) ? (rows as Ligne[]) : [];
  } catch (erreur) {
    // Une table d'un lot plus récent absente de cette base (Manus, ancienne base) : rien à lire.
    if ((erreur as { code?: string })?.code === "ER_NO_SUCH_TABLE") return [];
    throw erreur;
  }
}

/** « AND colonne NOT IN (…) », ou rien. */
function horsDe(colonne: string, ids: Set<number>): { clause: string; params: number[][] } {
  return ids.size ? { clause: ` AND ${colonne} NOT IN (?)`, params: [[...ids]] } : { clause: "", params: [] };
}

/** Les autres articles qui rapportent les mêmes couples : calculés (D), jamais enregistrés. Lus aussi par l'explorateur (lot X1). */
export async function autresArticlesDesCouples(
  conn: PoolConnection,
  id: number,
  plantes: Set<number>,
  fiches: Set<number>,
  limite: number
): Promise<{ total: number; articles: PageDArticle["autres"]["articles"] }> {
  const horsPlantes = horsDe("l1.entite_id", plantes);
  const horsFiches = horsDe("l2.bibliography_entry_id", fiches);
  const depuis = `FROM litterature_liens l1
      JOIN litterature_liens l2 ON l2.entite_type = 'couple' AND l2.entite_id = l1.entite_id AND l2.entite_id2 = l1.entite_id2
           AND l2.bibliography_entry_id <> l1.bibliography_entry_id AND l2.statut IN ${PUBLICS}`;
  const ou = `WHERE l1.bibliography_entry_id = ? AND l1.entite_type = 'couple' AND l1.statut IN ${PUBLICS}${horsPlantes.clause}${horsFiches.clause}`;
  const params = [id, ...horsPlantes.params, ...horsFiches.params];
  const [compte] = await lignes(conn, `SELECT COUNT(DISTINCT l2.bibliography_entry_id) AS n ${depuis} ${ou}`, params);
  const articles = rangerAutresArticles(
    (
      await lignes(
        conn,
        `SELECT b.id, b.title, b.year, b.journal, COUNT(DISTINCT l2.entite_id, l2.entite_id2) AS communs
         ${depuis}
           JOIN bibliography_entries b ON b.id = l2.bibliography_entry_id
         ${ou}
         GROUP BY b.id, b.title, b.year, b.journal
         ORDER BY communs DESC, b.year IS NULL, b.year DESC, b.id
         LIMIT ${sqlInt(limite, { min: 1, max: 1000 })}`,
        params
      )
    ).map(r => ({
      id: Number(r.id),
      titre: texte(r.title),
      annee: nombre(r.year),
      revue: texte(r.journal) || null,
      adresse: `/articles/${Number(r.id)}`,
      communs: Number(r.communs),
    }))
  );
  return { total: Number(compte?.n ?? 0), articles };
}

export async function pageDeLArticle(o: OptionsPageArticle): Promise<PageDArticle | null> {
  return withMysqlConnection(async conn => {
    const [b] = await lignes(conn, "SELECT id, entry_type, title, authors, year, journal, doi, url, wikidata_qid, abstract FROM bibliography_entries WHERE id = ?", [o.id]);
    if (!b) return null;
    const plantes = o.admin ? new Set<number>() : o.plantesMasquees;
    const fiches = o.admin ? new Set<number>() : o.fichesMasquees;

    // Le résumé et l'extrait : seulement sous licence libre, lue sur un lien de cette fiche.
    const licences = await lignes(
      conn,
      `SELECT licence, extrait, plant_id FROM litterature_liens
        WHERE bibliography_entry_id = ? AND statut IN ${PUBLICS} AND licence IS NOT NULL
        ORDER BY (statut = 'validé') DESC, id`,
      [o.id]
    );
    const libres = licences.filter(l => licenceLibre(l.licence) && !(l.plant_id !== null && plantes.has(Number(l.plant_id))));
    const licence = libres.length ? texte(libres[0].licence) : null;
    const resume = licence && texte(b.abstract) ? texte(b.abstract).slice(0, LONGUEUR_MAX_RESUME) : null;
    const extrait = licence ? (libres.map(l => unePhrase(l.extrait)).find(Boolean) ?? null) : null;

    // Les couples rapportés.
    const couplesLus = (
      await lignes(
        conn,
        `SELECT l.entite_id AS plant_id, l.entite_id2 AS molecule_id, l.statut FROM litterature_liens l
          WHERE l.bibliography_entry_id = ? AND l.entite_type = 'couple' AND l.statut IN ${PUBLICS}`,
        [o.id]
      )
    ).filter(l => !plantes.has(Number(l.plant_id)));
    const idsPlantes = [...new Set(couplesLus.map(l => Number(l.plant_id)))];
    const idsMolecules = [...new Set(couplesLus.map(l => Number(l.molecule_id)))];
    const nomsPlantes = new Map<number, { nom: string; nomLatin: string | null }>();
    if (idsPlantes.length)
      for (const r of await lignes(conn, "SELECT id, name, latin_name FROM plants WHERE id IN (?)", [idsPlantes]))
        nomsPlantes.set(Number(r.id), { nom: texte(r.name) || texte(r.latin_name), nomLatin: texte(r.latin_name) || null });
    const nomsMolecules = new Map<number, string>();
    if (idsMolecules.length) for (const r of await lignes(conn, "SELECT id, name FROM molecules WHERE id IN (?)", [idsMolecules])) nomsMolecules.set(Number(r.id), texte(r.name));
    const couples: CoupleDeLArticle[] = couplesLus.map(l => {
      const p = Number(l.plant_id);
      const m = Number(l.molecule_id);
      const np = nomsPlantes.get(p);
      return {
        plante: { id: p, nom: np?.nom || `Plante ${p}`, nomLatin: np?.nomLatin ?? null },
        molecule: { id: m, nom: nomsMolecules.get(m) || `Molécule ${m}` },
        valide: texte(l.statut) === "validé",
      };
    });
    const groupes = grouperCouplesParPlante(couples);
    const totalCouples = groupes.reduce((n, g) => n + g.total, 0);
    const page = pageDeComposition(groupes, o.offset, o.limit);

    // Les fiches dont il traite, par type et par sigle.
    const traiteLu = (await lignes(conn, "SELECT entity_type, entity_id, provenance FROM bibliography_entity_links WHERE bibliography_id = ?", [o.id])).filter(l => {
      const sigle = lireProvenance(l.provenance);
      if (!o.admin && (sigle === "P" || sigle === "N")) return false;
      return !(texte(l.entity_type) === "plant" && plantes.has(Number(l.entity_id)));
    });
    const comptes = new Map<string, { type: string; sigle: Provenance; nombre: number }>();
    for (const l of traiteLu) {
      const type = TYPE_DE_L_ENTITE[texte(l.entity_type)] ?? texte(l.entity_type);
      const sigle = lireProvenance(l.provenance);
      const k = `${type}:${sigle}`;
      if (!comptes.has(k)) comptes.set(k, { type, sigle, nombre: 0 });
      comptes.get(k)!.nombre++;
    }
    const rangType = (t: string) => {
      const i = (TYPES_DE_LA_VUE as readonly string[]).indexOf(t);
      return i < 0 ? 99 : i;
    };
    const traite = [...comptes.values()].sort((a, c) => rangType(a.type) - rangType(c.type) || RANG_DE_PROVENANCE.indexOf(a.sigle) - RANG_DE_PROVENANCE.indexOf(c.sigle));

    // Ses axes, par lien direct ; un identifiant qui n'est que celui d'un thème garde son nom de thème.
    const ranges = await axesDUnArticle(conn, o.id, { directs: true });
    const axes = [...ranges.axes.filter(a => a.voie === "direct"), ...ranges.themes]
      .sort((a, b) => comparerNaturel(a.nom, b.nom) || a.id - b.id)
      .map(({ id, code, nom }) => ({ id, code, nom, adresse: `/axes-recherche/${encodeURIComponent(code)}` }));

    // Ses citations, dans le sens de la vue : « is_cited_by » se lit à l'envers.
    let cite = 0;
    let citePar = 0;
    for (const r of await lignes(
      conn,
      `SELECT source_id, target_id, relation_type FROM bibliography_cross_citations
        WHERE (source_id = ? OR target_id = ?) AND source_id IS NOT NULL AND target_id IS NOT NULL`,
      [o.id, o.id]
    )) {
      const inverse = texte(r.relation_type) === "is_cited_by";
      const a = Number(inverse ? r.target_id : r.source_id);
      const c = Number(inverse ? r.source_id : r.target_id);
      if (a === c) continue;
      if (a === o.id && !fiches.has(c)) cite++;
      else if (c === o.id && !fiches.has(a)) citePar++;
    }

    const autres = await autresArticlesDesCouples(conn, o.id, plantes, fiches, AUTRES_ARTICLES_MAX);

    const fiche: PageDArticle["fiche"] = {
      id: Number(b.id),
      type: texte(b.entry_type) || null,
      titre: texte(b.title),
      auteurs: texte(b.authors) || null,
      annee: nombre(b.year),
      revue: texte(b.journal) || null,
      doi: normalizeDoi(texte(b.doi)) || null,
      adresse: adresseSure(b.url),
      wikidataQid: texte(b.wikidata_qid) || null,
      resume,
      extrait,
      licence,
    };
    if (o.admin) {
      fiche.masquee = o.fichesMasquees.has(o.id);
      fiche.adresseAdmin = `/admin/sources/entrees/${o.id}`;
    }
    const nTraite = traite.reduce((n, t) => n + t.nombre, 0);
    return {
      fiche,
      apporte: { couples: totalCouples, plantes: groupes.length, traite, axes: axes.length, citations: { cite, citePar } },
      aucunLien: totalCouples === 0 && nTraite === 0 && axes.length === 0 && cite + citePar === 0,
      composition: { total: totalCouples, offset: o.offset, nextOffset: page.nextOffset, groupes: page.groupes },
      axes,
      autres: { provenance: "D", ...autres },
    };
  });
}

export { COUPLES_PAR_PAGE };
