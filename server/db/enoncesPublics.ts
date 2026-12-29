/**
 * Lot S1 : les énoncés visibles, en lecture (décision de Ted, 24.12).
 *
 * Toute lecture publique d'un énoncé passe par ce module. Quatre règles :
 *   - un énoncé n'est lu que s'il est public (ENONCE_PUBLIC : enonces.publique = 1) ;
 *   - les colonnes de CHAMPS_JAMAIS_PUBLICS (shared/enonces.ts), sources_texte la première, ne sont
 *     jamais lues ici, sauf la clé, rendue courte ; un lien vers l'espace de notes est retiré des
 *     autres textes ;
 *   - un pont n'est lu que s'il est accepté ; ni document de travail, ni lieu-période (de celui-ci,
 *     seuls le nom écrit sur le pont et, depuis le lot X1, l'identifiant sont rendus : de quoi ouvrir
 *     l'explorateur autour de lui) ;
 *   - une plante masquée, une fiche de bibliographie masquée n'est ni nommée ni comptée.
 *
 * Un thème porte l'énoncé jusqu'à son axe (theme_axe) ; un énoncé relié à un axe seulement
 * n'apparaît que sur l'axe. Rien n'est écrit ; les voisins sont calculés (D).
 *
 * Les textes SQL gardent leurs littéraux (« 'Acceptée' », « e.publique = 1 ») : le test des champs
 * sensibles reconnaît à eux une lecture permise (server/test-support/champs-sensibles.ts).
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { lireFichesVisees } from "./fichesVisees";
import { fichesMasquees } from "./fichesMasquees";
import { motifContient } from "./ordreNaturel";
import { plantesMasquees } from "./plantesMasquees";
import { sqlInt, SQL_OFFSET_MAX } from "./sqlInt";
import { normalizeDoi } from "../_core/openalex";
import { unePhrase } from "../litterature/affichage";
import { formeDe, type Forme, type ObjetNomme } from "../../shared/formes";
import { adresseDUnObjet } from "../../shared/objets";
import { adresseDe } from "../../shared/relations";
import { comparerNaturel } from "../../shared/ordreNaturel";
import {
  ECHELLE_AUCUNE,
  ENONCES_PAR_PAGE_MAX,
  VOISINS_MAX,
  adresseDeLAxe,
  cleCourte,
  couperAffirmation,
  enCamel,
  normaliserSujet,
  sansLienDesNotes,
  type AxeDEnonce,
  type CarteDEnonce,
  type CibleDEnonce,
  type CompteDeValeur,
  type FiltresDesEnonces,
  type LigneDEnonce,
  type LigneDEnonceDUnObjet,
  type ObjetDesEnonces,
  type PageDEnonces,
  type ThemeDEnonce,
  type VoisinDEnonce,
} from "../../shared/enonces";

type Ligne = Record<string, any>;

/** La condition de toute lecture publique d'enonces (alias « e »). */
export const ENONCE_PUBLIC = "e.publique = 1";
/** La condition de toute lecture publique d'un pont (alias « r »). */
const PONT_ACCEPTE = "r.objet_table = 'enonces' AND r.statut = 'Acceptée'";

/** La seule lecture publique de theme_axe : quel axe porte quel thème (REQUETES_PERMISES). */
export const REQUETE_THEME_AXE = "SELECT thematic_axis_id, research_axis_id FROM theme_axe";

/** Les colonnes d'enonces que rend la carte publique : toutes, sauf CHAMPS_JAMAIS_PUBLICS (un test veille). */
export const COLONNES_DE_LA_CARTE_PUBLIQUE = [
  "id",
  "assertion",
  "sujet",
  "predicat",
  "objet",
  "type_relation",
  "nature_du_lien",
  "portee",
  "statut",
  "niveau_preuve",
  "confiance",
  "reference_verifiee",
  "date_verification",
  "date_verification_texte",
  "justification",
  "conditions",
  "mecanisme",
  "type_transformation",
  "entree_avant_transformation",
  "entree_apres_transformation",
  "produits_emissions",
  "effet_olfactif",
  "echelle",
  "reversibilite",
  "processus_central",
  "etiquettes",
  "methode",
  "sujet_type",
  "sujet_ref_id",
  "objet_type",
  "objet_ref_id",
  "extrait",
  "cree_le",
  "modifie_le",
  "statut_modifie_le",
  "publique",
  "publie_le",
] as const;

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

/** La table (lot L2) ou la colonne (lot S1) manque : la migration n'est pas jouée, aucun énoncé n'est public. */
function migrationAbsente(erreur: unknown): boolean {
  const code = (erreur as { code?: string })?.code;
  return code === "ER_NO_SUCH_TABLE" || code === "ER_BAD_FIELD_ERROR";
}

/** Parmi ces identifiants, ceux des énoncés publics. */
export async function idsDesEnoncesPublics(conn: PoolConnection, ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  try {
    return new Set((await lignes(conn, `SELECT e.id FROM enonces e WHERE ${ENONCE_PUBLIC} AND e.id IN (?)`, [[...new Set(ids)]])).map(r => Number(r.id)));
  } catch (erreur) {
    if (migrationAbsente(erreur)) return new Set();
    throw erreur;
  }
}

export async function estEnoncePublic(id: number): Promise<boolean> {
  return withMysqlConnection(async conn => (await idsDesEnoncesPublics(conn, [id])).has(id));
}

/** Le nom d'un énoncé public dans une liste de liens : son affirmation. */
export async function nomsDesEnoncesPublics(conn: PoolConnection, ids: number[]): Promise<Map<number, string>> {
  if (!ids.length) return new Map();
  return new Map(
    (await lignes(conn, `SELECT e.id, e.assertion FROM enonces e WHERE ${ENONCE_PUBLIC} AND e.id IN (?)`, [ids])).map(r => [
      Number(r.id),
      sansLienDesNotes(String(r.assertion)),
    ])
  );
}

/* ---- Les liens d'une série d'énoncés ---- */

type Themes = Map<number, ThemeDEnonce>;
type Axes = Map<number, Omit<AxeDEnonce, "direct">>;

/** Les axes de recherche et les thèmes, avec l'axe qui porte chaque thème. */
export async function lireAxesEtThemes(conn: PoolConnection): Promise<{ axes: Axes; themes: Themes }> {
  const axes: Axes = new Map(
    (await lignes(conn, "SELECT id, code, name FROM research_axes")).map(a => [
      Number(a.id),
      { id: Number(a.id), code: String(a.code), nom: String(a.name), adresse: adresseDeLAxe(String(a.code)) },
    ])
  );
  const axeDuTheme = new Map((await lignes(conn, REQUETE_THEME_AXE)).map(t => [Number(t.thematic_axis_id), Number(t.research_axis_id)]));
  const themes: Themes = new Map(
    (await lignes(conn, "SELECT id, axis_code, name FROM thematic_axes")).map(t => {
      const id = Number(t.id);
      const axe = axeDuTheme.get(id);
      return [id, { id, code: String(t.axis_code), nom: String(t.name), axeId: axe !== undefined && axes.has(axe) ? axe : null }];
    })
  );
  return { axes, themes };
}

type PontAccepte = { id: number; enonceId: number; champ: string; cibleType: string; cibleId: number | null; libelle: string | null; methode: string };

/** Les ponts acceptés de ces énoncés. */
async function lirePonts(conn: PoolConnection, ids: number[]): Promise<PontAccepte[]> {
  if (!ids.length) return [];
  return (
    await lignes(
      conn,
      `SELECT r.id, r.objet_id, r.champ, r.cible_type, r.cible_id, r.cible_libelle, r.methode FROM rapprochements_proposes r
        WHERE ${PONT_ACCEPTE} AND r.objet_id IN (?) ORDER BY FIELD(r.champ, 'sujet', 'objet', 'contexte'), r.id`,
      [ids]
    )
  ).map(r => ({
    id: Number(r.id),
    enonceId: Number(r.objet_id),
    champ: String(r.champ),
    cibleType: String(r.cible_type),
    cibleId: r.cible_id === null ? null : Number(r.cible_id),
    libelle: r.cible_libelle === null ? null : String(r.cible_libelle),
    methode: String(r.methode),
  }));
}

/** Les notices publiques sur lesquelles s'appuient ces énoncés publics. */
async function lireNotices(conn: PoolConnection, ids: number[]): Promise<Ligne[]> {
  if (!ids.length) return [];
  const masquees = await fichesMasquees();
  return (
    await lignes(
      conn,
      `SELECT l.enonce_id, be.id, be.title, be.year, be.doi FROM enonce_entree_liens l
         JOIN enonces e ON e.id = l.enonce_id
         JOIN bibliography_entries be ON be.id = l.bibliography_entry_id
        WHERE ${ENONCE_PUBLIC} AND l.enonce_id IN (?) ORDER BY be.year IS NULL, be.year DESC, be.id`,
      [ids]
    )
  ).filter(r => !masquees.has(Number(r.id)));
}

interface LiensDEnonce {
  ponts: PontAccepte[];
  cibles: CibleDEnonce[];
  axes: AxeDEnonce[];
  themes: ThemeDEnonce[];
}

/** Les ponts visibles de chaque énoncé, ses cibles, ses axes et ses thèmes. */
async function lireLiens(conn: PoolConnection, ids: number[]): Promise<Map<number, LiensDEnonce>> {
  const ponts = await lirePonts(conn, ids);
  const idsDe = (type: string) => [...new Set(ponts.filter(p => p.cibleType === type && p.cibleId !== null).map(p => p.cibleId!))];
  const noms = async (table: "plants" | "molecules", liste: number[]) =>
    new Map(liste.length ? (await lignes(conn, `SELECT id, name FROM ${table} WHERE id IN (?)`, [liste])).map(r => [Number(r.id), String(r.name)] as const) : []);
  const masquees = await plantesMasquees();
  const plantes = await noms("plants", idsDe("Taxon").filter(id => !masquees.has(id)));
  const molecules = await noms("molecules", idsDe("Molécule"));
  const { axes, themes } = await lireAxesEtThemes(conn);

  const liens = new Map<number, LiensDEnonce>(ids.map(id => [id, { ponts: [], cibles: [], axes: [], themes: [] }]));
  for (const p of ponts) {
    const l = liens.get(p.enonceId);
    if (!l) continue;
    if (p.cibleType === "Lieu-période") {
      if (!p.libelle) continue;
      l.cibles.push({ champ: p.champ, type: "lieu-période", id: null, nom: sansLienDesNotes(p.libelle), adresse: null });
    } else if (p.cibleId === null) {
      continue;
    } else if (p.cibleType === "Taxon" || p.cibleType === "Molécule") {
      const type = p.cibleType === "Taxon" ? "plante" : "molécule";
      const nom = (p.cibleType === "Taxon" ? plantes : molecules).get(p.cibleId);
      if (nom === undefined) continue;
      l.cibles.push({ champ: p.champ, type, id: p.cibleId, nom, adresse: adresseDe(type, p.cibleId) });
    } else if (p.cibleType === "Axe" && axes.has(p.cibleId)) {
      if (!l.axes.some(a => a.id === p.cibleId)) l.axes.push({ ...axes.get(p.cibleId)!, direct: true });
    } else if (p.cibleType === "Thème" && themes.has(p.cibleId)) {
      if (!l.themes.some(t => t.id === p.cibleId)) l.themes.push(themes.get(p.cibleId)!);
    } else continue;
    l.ponts.push(p);
  }
  for (const l of liens.values()) {
    for (const t of l.themes) if (t.axeId !== null && !l.axes.some(a => a.id === t.axeId)) l.axes.push({ ...axes.get(t.axeId)!, direct: false });
    l.axes.sort((a, b) => comparerNaturel(a.code, b.code));
    l.themes.sort((a, b) => comparerNaturel(a.nom, b.nom));
  }
  return liens;
}

/** Les lignes d'une page, dans l'ordre des identifiants reçus. */
async function composerLignes(conn: PoolConnection, ids: number[], noticesLues?: Ligne[]): Promise<LigneDEnonce[]> {
  if (!ids.length) return [];
  const parId = new Map(
    (
      await lignes(
        conn,
        `SELECT e.id, e.cle, e.assertion, e.sujet, e.predicat, e.objet, e.type_relation, e.statut, e.echelle, e.niveau_preuve, e.confiance,
                e.nature_du_lien, e.portee, e.reference_verifiee
           FROM enonces e WHERE ${ENONCE_PUBLIC} AND e.id IN (?)`,
        [ids]
      )
    ).map(r => [Number(r.id), r])
  );
  const liens = await lireLiens(conn, ids);
  const notices = new Map<number, number>();
  for (const n of noticesLues ?? (await lireNotices(conn, ids))) notices.set(Number(n.enonce_id), (notices.get(Number(n.enonce_id)) ?? 0) + 1);
  const court = (v: unknown) => couperAffirmation(sansLienDesNotes(v as string | null));
  return ids.flatMap(id => {
    const r = parId.get(id);
    if (!r) return [];
    const { cibles, axes, themes } = liens.get(id)!;
    return [
      {
        id,
        cleCourte: cleCourte(String(r.cle)),
        assertion: court(r.assertion) ?? "",
        sujet: court(r.sujet),
        predicat: court(r.predicat),
        objet: court(r.objet),
        typeRelation: r.type_relation ?? null,
        statut: String(r.statut),
        echelle: r.echelle || null,
        niveauPreuve: r.niveau_preuve ?? null,
        confiance: r.confiance ?? null,
        natureDuLien: court(r.nature_du_lien) || null,
        portee: court(r.portee) || null,
        referenceVerifiee: court(r.reference_verifiee) || null,
        cibles,
        axes,
        themes,
        notices: notices.get(id) ?? 0,
      },
    ];
  });
}

/** Du plus récemment vérifié au plus ancien (sans date en dernier), puis par clé. */
const ORDRE = "ORDER BY e.date_verification IS NULL, e.date_verification DESC, e.cle, e.id";

const page = (total: number, decalage: number, rendus: number) => ({
  total,
  decalage,
  suivant: decalage + rendus < total ? decalage + rendus : null,
});

/* ---- enonces.liste ---- */

export interface OptionsListe {
  echelle?: string;
  statut?: string;
  typeRelation?: string;
  axeId?: number;
  themeId?: number;
  q?: string;
  limite: number;
  decalage: number;
}

type Condition = { sql: string; params: unknown[] };
const FACETTES = ["statut", "echelle", "type_relation"] as const;

export async function listeDesEnoncesPublics(conn: PoolConnection, o: OptionsListe): Promise<PageDEnonces & { filtres: FiltresDesEnonces }> {
  const { axes, themes } = await lireAxesEtThemes(conn);
  const conditions = new Map<string, Condition>();
  if (o.statut) conditions.set("statut", { sql: "e.statut = ?", params: [o.statut] });
  if (o.echelle)
    conditions.set("echelle", o.echelle === ECHELLE_AUCUNE ? { sql: "(e.echelle IS NULL OR e.echelle = '')", params: [] } : { sql: "e.echelle = ?", params: [o.echelle] });
  if (o.typeRelation) conditions.set("type_relation", { sql: "e.type_relation = ?", params: [o.typeRelation] });
  const relieA = (cible: string, params: unknown[]): Condition => ({
    sql: `EXISTS (SELECT 1 FROM rapprochements_proposes r WHERE ${PONT_ACCEPTE} AND r.objet_id = e.id AND (${cible}))`,
    params,
  });
  if (o.themeId !== undefined) conditions.set("theme", relieA("r.cible_type = 'Thème' AND r.cible_id = ?", [o.themeId]));
  if (o.axeId !== undefined) {
    const siens = [...themes.values()].filter(t => t.axeId === o.axeId).map(t => t.id);
    conditions.set(
      "axe",
      siens.length
        ? relieA("(r.cible_type = 'Axe' AND r.cible_id = ?) OR (r.cible_type = 'Thème' AND r.cible_id IN (?))", [o.axeId, siens])
        : relieA("r.cible_type = 'Axe' AND r.cible_id = ?", [o.axeId])
    );
  }
  const q = o.q?.trim();
  if (q) {
    // Sans casse ni accents ; de la clé, la seule partie publique.
    const colonnes = ["e.assertion", "e.sujet", "e.predicat", "e.objet", "SUBSTRING_INDEX(e.cle, '#', -1)"];
    conditions.set("q", {
      sql: `(${colonnes.map(c => `${c} COLLATE utf8mb4_unicode_ci LIKE ?`).join(" OR ")})`,
      params: colonnes.map(() => motifContient(q)),
    });
  }
  const ou = (sauf?: string): Condition => {
    const gardees = [...conditions].filter(([nom]) => nom !== sauf).map(([, c]) => c);
    return { sql: [ENONCE_PUBLIC, ...gardees.map(c => c.sql)].join(" AND "), params: gardees.flatMap(c => c.params) };
  };

  const filtre = ou();
  const [{ n }] = await lignes(conn, `SELECT COUNT(*) AS n FROM enonces e WHERE ${filtre.sql}`, filtre.params);
  const limite = sqlInt(o.limite, { min: 1, max: ENONCES_PAR_PAGE_MAX });
  const decalage = sqlInt(o.decalage, { min: 0, max: SQL_OFFSET_MAX });
  const ids = (await lignes(conn, `SELECT e.id FROM enonces e WHERE ${filtre.sql} ${ORDRE} LIMIT ${limite} OFFSET ${decalage}`, filtre.params)).map(r => Number(r.id));

  // Les comptes d'un filtre tiennent compte des autres filtres, pas de lui-même.
  const comptes: Record<string, CompteDeValeur[]> = {};
  for (const colonne of FACETTES) {
    const f = ou(colonne);
    comptes[colonne] = (
      await lignes(conn, `SELECT NULLIF(e.${colonne}, '') AS valeur, COUNT(*) AS n FROM enonces e WHERE ${f.sql} GROUP BY valeur ORDER BY valeur IS NULL, n DESC, valeur`, f.params)
    ).map(r => ({ valeur: r.valeur === null ? null : String(r.valeur), n: Number(r.n) }));
  }

  // Les axes et les thèmes qui portent au moins un énoncé public.
  const relies = await lignes(
    conn,
    `SELECT DISTINCT r.cible_type, r.cible_id FROM rapprochements_proposes r JOIN enonces e ON e.id = r.objet_id
      WHERE ${PONT_ACCEPTE} AND ${ENONCE_PUBLIC} AND r.cible_type IN ('Axe', 'Thème') AND r.cible_id IS NOT NULL`
  );
  const themesRelies = relies.filter(r => r.cible_type === "Thème").map(r => themes.get(Number(r.cible_id))).filter((t): t is ThemeDEnonce => Boolean(t));
  const axesRelies = new Set([...relies.filter(r => r.cible_type === "Axe").map(r => Number(r.cible_id)), ...themesRelies.map(t => t.axeId)]);
  return {
    lignes: await composerLignes(conn, ids),
    ...page(Number(n), o.decalage, ids.length),
    filtres: {
      statuts: comptes.statut,
      echelles: comptes.echelle,
      typesRelation: comptes.type_relation,
      axes: [...axes.values()]
        .filter(a => axesRelies.has(a.id))
        .sort((a, b) => comparerNaturel(a.code, b.code))
        .map(a => ({
          id: a.id,
          code: a.code,
          nom: a.nom,
          themes: themesRelies.filter(t => t.axeId === a.id).sort((x, y) => comparerNaturel(x.nom, y.nom)).map(t => ({ id: t.id, nom: t.nom })),
        })),
    },
  };
}

/* ---- enonces.parObjet ---- */

export async function enoncesDUnObjet(
  conn: PoolConnection,
  o: { type: ObjetDesEnonces; id: number; limite: number; decalage: number }
): Promise<PageDEnonces<LigneDEnonceDUnObjet>> {
  let ids: number[];
  const via = new Map<number, { id: number; nom: string }>();
  const parPont = async (cibleType: string, cibles: number[]) =>
    cibles.length
      ? await lignes(
          conn,
          `SELECT e.id, r.cible_id FROM enonces e JOIN rapprochements_proposes r ON r.objet_id = e.id
            WHERE ${ENONCE_PUBLIC} AND ${PONT_ACCEPTE} AND r.cible_type = ? AND r.cible_id IN (?) ${ORDRE}`,
          [cibleType, cibles]
        )
      : [];
  const uniques = (rows: Ligne[]) => [...new Set(rows.map(r => Number(r.id)))];
  if (o.type === "article") {
    ids = uniques(
      await lignes(
        conn,
        `SELECT e.id FROM enonces e JOIN enonce_entree_liens l ON l.enonce_id = e.id WHERE ${ENONCE_PUBLIC} AND l.bibliography_entry_id = ? ${ORDRE}`,
        [o.id]
      )
    );
  } else if (o.type === "axe") {
    // Un thème compte pour son axe : ses énoncés d'abord, thème par thème, puis ceux reliés à l'axe directement.
    const { themes } = await lireAxesEtThemes(conn);
    const siens = [...themes.values()].filter(t => t.axeId === o.id).sort((a, b) => comparerNaturel(a.nom, b.nom));
    const parTheme = await parPont("Thème", siens.map(t => t.id));
    ids = [];
    for (const t of siens) {
      for (const id of uniques(parTheme.filter(r => Number(r.cible_id) === t.id))) {
        if (via.has(id)) continue;
        via.set(id, { id: t.id, nom: t.nom });
        ids.push(id);
      }
    }
    ids.push(...uniques(await parPont("Axe", [o.id])).filter(id => !via.has(id)));
  } else {
    ids = uniques(await parPont({ plante: "Taxon", molecule: "Molécule", theme: "Thème" }[o.type], [o.id]));
  }
  const choisis = ids.slice(o.decalage, o.decalage + o.limite);
  const notices = await lireNotices(conn, choisis);
  return {
    lignes: (await composerLignes(conn, choisis, notices)).map(l => ({
      ...l,
      via: via.get(l.id) ?? null,
      articles: notices
        .filter(n => Number(n.enonce_id) === l.id)
        .map(n => ({ id: Number(n.id), titre: String(n.title ?? ""), annee: n.year === null ? null : Number(n.year) })),
    })),
    ...page(ids.length, o.decalage, choisis.length),
  };
}

/* ---- L'explorateur (lot X1, server/db/sousGraphe.ts) ---- */

export interface EnonceDeLExplorateur {
  id: number;
  cle: string;
  assertion: string;
  statut: string;
  echelle: string | null;
  publique: boolean;
  /** Le sigle et l'identifiant de son pont vers la fiche ouverte. */
  sigle: "V" | "P";
  pontId: number;
  /** Les notices sur lesquelles il s'appuie. */
  articles: number[];
}

/** Ce qu'un pont vise, pour chaque centre de l'explorateur que des énoncés rejoignent. */
export const CIBLE_DU_CENTRE = { plante: "Taxon", "molécule": "Molécule", "lieu-période": "Lieu-période" } as const;
export type CentreDesEnonces = keyof typeof CIBLE_DU_CENTRE;

/** Le nom d'un lieu-période, écrit sur le pont accepté d'un énoncé public ; null s'il n'y en a pas : le lieu n'est pas public. */
export async function nomPublicDuLieuPeriode(conn: PoolConnection, id: number): Promise<string | null> {
  const [r] = await lignes(
    conn,
    `SELECT MIN(r.cible_libelle) AS nom FROM enonces e JOIN rapprochements_proposes r ON r.objet_id = e.id
      WHERE ${ENONCE_PUBLIC} AND ${PONT_ACCEPTE} AND r.cible_type = 'Lieu-période' AND r.cible_id = ?`,
    [id]
  );
  return r?.nom ? sansLienDesNotes(String(r.nom)) : null;
}

/** Les énoncés publics reliés à une plante, à une molécule ou à un lieu-période par un pont accepté. */
export async function enoncesPourLExplorateur(conn: PoolConnection, type: CentreDesEnonces, id: number): Promise<EnonceDeLExplorateur[]> {
  const lus = await lignes(
    conn,
    `SELECT e.id, e.cle, e.assertion, e.statut, e.echelle, MIN(r.id) AS pont_id FROM enonces e JOIN rapprochements_proposes r ON r.objet_id = e.id
      WHERE ${ENONCE_PUBLIC} AND ${PONT_ACCEPTE} AND r.cible_type = ? AND r.cible_id = ?
      GROUP BY e.id, e.cle, e.assertion, e.statut, e.echelle ORDER BY e.id`,
    [CIBLE_DU_CENTRE[type], id]
  );
  const notices = await lireNotices(conn, lus.map(r => Number(r.id)));
  return lus.map(r => ({
    id: Number(r.id),
    cle: cleCourte(String(r.cle)),
    assertion: couperAffirmation(sansLienDesNotes(String(r.assertion))) ?? "",
    statut: String(r.statut),
    echelle: r.echelle || null,
    publique: true,
    sigle: "V" as const,
    pontId: Number(r.pont_id),
    articles: notices.filter(n => Number(n.enonce_id) === Number(r.id)).map(n => Number(n.id)),
  }));
}

/* ---- Les formes écrites (lot X1, parcours 2) : le sujet et l'objet d'un énoncé public ---- */

const formesEcrites = (r: Ligne, cotes: ReadonlyArray<"sujet" | "objet">, cible: ObjetNomme | null): Forme[] => {
  const enonce: ObjetNomme = { type: "énoncé", id: Number(r.id), nom: cleCourte(String(r.cle)), adresse: adresseDUnObjet("énoncé", Number(r.id)) };
  return cotes.flatMap(cote => (r[cote] && String(r[cote]).trim() ? [formeDe(sansLienDesNotes(String(r[cote])), `enonces.${cote}`, enonce, cible)] : []));
};

/** Le côté écrit de chaque énoncé public qu'un pont accepté relie à la fiche : c'est lui qui la nomme. */
export async function formesDesEnoncesPublics(conn: PoolConnection, type: "plante" | "molécule", cible: ObjetNomme): Promise<Forme[]> {
  const lus = await lignes(
    conn,
    `SELECT DISTINCT e.id, e.cle, e.sujet, e.objet, r.champ FROM enonces e JOIN rapprochements_proposes r ON r.objet_id = e.id
      WHERE ${ENONCE_PUBLIC} AND ${PONT_ACCEPTE} AND r.cible_type = ? AND r.cible_id = ? AND r.champ IN ('sujet', 'objet') ORDER BY e.id, r.champ DESC`,
    [CIBLE_DU_CENTRE[type], cible.id]
  );
  return lus.flatMap(r => formesEcrites(r, [r.champ as "sujet" | "objet"], cible));
}

/** Le sujet et l'objet écrits d'un énoncé, s'il est public ; rien ne dit ici ce qu'ils nomment. */
export async function formesDUnEnoncePublic(conn: PoolConnection, id: number): Promise<Forme[]> {
  const [r] = await lignes(conn, `SELECT e.id, e.cle, e.sujet, e.objet FROM enonces e WHERE ${ENONCE_PUBLIC} AND e.id = ?`, [id]);
  return r ? formesEcrites(r, ["sujet", "objet"], null) : [];
}

/** Les énoncés publics dont un texte répond à la condition (alias « e »), par clé ; les liens des notes retirés. */
export async function chercherDansLesEnoncesPublics(conn: PoolConnection, condition: { sql: string; params: unknown[] }, limite: number): Promise<Array<{ id: number; cle: string; sujet: string | null; objet: string | null; assertion: string }>> {
  const lus = await lignes(conn, `SELECT e.id, e.cle, e.sujet, e.objet, e.assertion FROM enonces e WHERE ${ENONCE_PUBLIC} AND ${condition.sql} ORDER BY e.cle, e.id LIMIT ${sqlInt(limite, { min: 1, max: 500 })}`, condition.params);
  return lus.map(r => ({ id: Number(r.id), cle: cleCourte(String(r.cle)), sujet: sansLienDesNotes(r.sujet as string | null), objet: sansLienDesNotes(r.objet as string | null), assertion: sansLienDesNotes(String(r.assertion)) }));
}

/** Parmi ces ponts acceptés, ou ces appuis d'énoncés publics, ceux posés depuis la date. */
export async function datesDesLiensPublics(conn: PoolConnection, table: string, cles: string[], depuis: string): Promise<Set<string>> {
  const garde = new Set<string>();
  const ids = cles.filter(c => /^\d+$/.test(c)).map(Number);
  const paires = cles.filter(c => c.includes("-")).map(c => c.split("-").map(Number));
  if (table === "rapprochements_proposes" && ids.length)
    for (const r of await lignes(conn, `SELECT r.id FROM rapprochements_proposes r WHERE ${PONT_ACCEPTE} AND r.id IN (?) AND COALESCE(r.decide_le, r.cree_le) >= ?`, [ids, depuis])) garde.add(String(r.id));
  if (table === "enonce_entree_liens")
    for (const [cible, valeurs] of [["l.id", ids], ["(l.enonce_id, l.bibliography_entry_id)", paires]] as const) {
      if (!valeurs.length) continue;
      for (const r of await lignes(
        conn,
        `SELECT l.id, l.enonce_id, l.bibliography_entry_id FROM enonce_entree_liens l JOIN enonces e ON e.id = l.enonce_id WHERE ${ENONCE_PUBLIC} AND ${cible} IN (?) AND l.cree_le >= ?`,
        [valeurs, depuis]
      ))
        garde.add(cible === "l.id" ? String(r.id) : `${r.enonce_id}-${r.bibliography_entry_id}`);
    }
  return garde;
}

/* ---- enonces.carte ---- */

function etiquettes(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v !== "string") return [];
  try {
    const t = JSON.parse(v);
    return Array.isArray(t) ? t.map(String) : [];
  } catch {
    return [];
  }
}

/** La carte publique d'un énoncé, ou null s'il n'existe pas ou n'est pas public. */
export async function carteDUnEnoncePublic(conn: PoolConnection, id: number): Promise<CarteDEnonce | null> {
  const colonnes = COLONNES_DE_LA_CARTE_PUBLIQUE.map(c => (c === "date_verification" ? "DATE_FORMAT(e.date_verification, '%Y-%m-%d') AS date_verification" : `e.${c}`));
  const [e] = await lignes(conn, `SELECT e.cle, ${colonnes.join(", ")} FROM enonces e WHERE ${ENONCE_PUBLIC} AND e.id = ?`, [id]);
  if (!e) return null;
  const { ponts, cibles, axes, themes } = (await lireLiens(conn, [id])).get(id)!;

  const enonce: Record<string, unknown> = {};
  for (const c of COLONNES_DE_LA_CARTE_PUBLIQUE) enonce[enCamel(c)] = typeof e[c] === "string" ? sansLienDesNotes(e[c]) : e[c];
  Object.assign(enonce, {
    id,
    cle: cleCourte(String(e.cle)),
    publique: true,
    etiquettes: etiquettes(e.etiquettes).map(t => sansLienDesNotes(t)),
    // La règle du lot L3 : une phrase, 320 caractères au plus.
    extrait: unePhrase(enonce.extrait as string | null),
  });
  const lie = (champ: "sujet" | "objet") => cibles.find(c => c.champ === champ && c.id !== null) ?? null;
  // Le type et l'identifiant d'un côté ne sortent qu'avec la fiche qu'ils désignent, si elle est visible.
  for (const champ of ["sujet", "objet"] as const) {
    const visible = lie(champ) !== null;
    enonce[`${champ}Type`] = visible ? e[`${champ}_type`] : null;
    enonce[`${champ}RefId`] = visible && e[`${champ}_ref_id`] !== null ? Number(e[`${champ}_ref_id`]) : null;
  }
  const fiche = (champ: "sujet" | "objet") => {
    const c = lie(champ);
    return c ? { type: c.type, id: c.id!, nom: c.nom, adresse: c.adresse } : null;
  };

  // Ses voisins publics, calculés (D) : même sujet écrit, même objet relié.
  const sujet = normaliserSujet(e.sujet);
  const memeSujet = sujet
    ? (await lignes(conn, `SELECT e.id, e.sujet FROM enonces e WHERE ${ENONCE_PUBLIC} AND e.sujet IS NOT NULL AND e.id <> ? ORDER BY e.id`, [id]))
        .filter(r => normaliserSujet(r.sujet) === sujet)
        .map(r => Number(r.id))
    : [];
  const memeObjet = lie("objet")
    ? (
        await lignes(conn, `SELECT e.id FROM enonces e WHERE ${ENONCE_PUBLIC} AND e.objet_type = ? AND e.objet_ref_id = ? AND e.id <> ? ORDER BY e.id`, [
          e.objet_type,
          e.objet_ref_id,
          id,
        ])
      ).map(r => Number(r.id))
    : [];

  const visee = await lireFichesVisees(conn, ponts);
  return {
    enonce: enonce as CarteDEnonce["enonce"],
    sujetLie: fiche("sujet"),
    objetLie: fiche("objet"),
    articles: (await lireNotices(conn, [id])).map(r => ({
      id: Number(r.id),
      titre: String(r.title ?? ""),
      annee: r.year === null ? null : Number(r.year),
      doi: normalizeDoi(r.doi ? String(r.doi) : null),
      adresse: `/articles/${Number(r.id)}`,
      masquee: false,
    })),
    documents: [],
    ponts: ponts.map(p => ({
      id: p.id,
      champ: p.champ,
      cibleType: p.cibleType,
      cibleId: p.cibleId,
      cibleLibelle: sansLienDesNotes(p.libelle),
      methode: p.methode,
      statut: "Acceptée",
      sigle: "V" as const,
      adresse: adresseDuPont(p, axes),
      fiche: visee(p),
    })),
    voisins: {
      provenance: "D",
      memeSujet: { total: memeSujet.length, enonces: await lireVoisins(conn, memeSujet.slice(0, VOISINS_MAX)) },
      memeObjet: { total: memeObjet.length, enonces: await lireVoisins(conn, memeObjet.slice(0, VOISINS_MAX)) },
    },
    axes,
    themes,
  };
}

function adresseDuPont(p: PontAccepte, axes: AxeDEnonce[]): string | null {
  if (p.cibleId === null) return null;
  if (p.cibleType === "Taxon") return adresseDe("plante", p.cibleId);
  if (p.cibleType === "Molécule") return adresseDe("molécule", p.cibleId);
  if (p.cibleType === "Axe") return axes.find(a => a.id === p.cibleId)?.adresse ?? null;
  return null;
}

async function lireVoisins(conn: PoolConnection, ids: number[]): Promise<VoisinDEnonce[]> {
  if (!ids.length) return [];
  return (
    await lignes(conn, `SELECT e.id, e.cle, e.statut, e.echelle, e.assertion FROM enonces e WHERE ${ENONCE_PUBLIC} AND e.id IN (?) ORDER BY e.id`, [ids])
  ).map(r => ({
    id: Number(r.id),
    cle: cleCourte(String(r.cle)),
    statut: String(r.statut),
    echelle: r.echelle || null,
    affirmation: couperAffirmation(sansLienDesNotes(String(r.assertion))) ?? "",
  }));
}

/** Sans la migration du lot S1 (ou sans les tables du lot L2), une lecture publique répond comme s'il n'y avait aucun énoncé. */
export async function ouRien<T>(lecture: () => Promise<T>, rien: T): Promise<T> {
  try {
    return await lecture();
  } catch (erreur) {
    if (migrationAbsente(erreur)) return rien;
    throw erreur;
  }
}
