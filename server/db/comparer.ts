/**
 * Lot X1 : exploration.comparer. Lecture seule. Chaque côté est lu comme l'explorateur lit sa fiche
 * (lireLeCentre, server/db/sousGraphe.ts), sans plafond, avec les mêmes règles de visibilité ; les
 * comptes se font dans shared/comparer.ts. Aucune couche calculée n'y entre.
 *
 *   - molécule, plante : celles que la fiche contient, rapporte, ou sur lesquelles elle porte ;
 *   - article : les notices reliées à la fiche (« traite de ») et celles qui rapportent un de ses couples ;
 *     pour un énoncé, celles sur lesquelles il s'appuie ;
 *   - énoncé : reliés à la fiche par un pont ; pour un article, ceux qui s'appuient sur lui ;
 *   - axe : une fois chacun, quelle que soit sa voie.
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { idsDesEnoncesPublics } from "./enoncesPublics";
import { lireNoms } from "./relationsVoisines";
import { sourcesDesLignes, sourcesDistinctes, type LigneASourcer } from "./sourcesDesLignes";
import { lireLeCentre, type Lu, type OptionsSousGraphe } from "./sousGraphe";
import { comparer, etatDUnCote, type ComparaisonRendue, type CoteLu, type ObjetLu, type SuiviCompare } from "../../shared/comparer";
import { GROUPE_DES_ENONCES, plusFort } from "../../shared/dessin/etat";
import { designe, type Reference, type RelationAComparer, type TypeComparable } from "../../shared/exploration";
import { adresseDUnObjet } from "../../shared/objets";
import type { Provenance } from "../../shared/provenance";

const TRAITENT = "traite_de:entrant:article";
/** Les groupes dont les marques sont des couples : leurs notices rapportent un couple de la fiche. */
const COUPLES = ["contient:sortant:molécule", "contient:entrant:plante"];
/** Où se lit chaque relation, selon la fiche. */
const GROUPES: Record<TypeComparable, Partial<Record<RelationAComparer, readonly string[]>>> = {
  plante: { "molécule": ["contient:sortant:molécule"], "énoncé": [GROUPE_DES_ENONCES] },
  "molécule": { plante: ["contient:entrant:plante"], "énoncé": [GROUPE_DES_ENONCES] },
  article: {
    plante: ["rapporte:sortant:plante", "traite_de:sortant:plante"],
    "molécule": ["rapporte:sortant:molécule", "traite_de:sortant:molécule"],
    "énoncé": ["s_appuie_sur:entrant:énoncé"],
    axe: ["axes_de_l_article"],
  },
  "énoncé": { plante: ["porte_sur:sortant:plante"], "molécule": ["porte_sur:sortant:molécule"], article: ["s_appuie_sur:sortant:article"], axe: ["porte_sur:sortant:axe"] },
};

export interface DemandeDeComparaison {
  a: Reference;
  b: Reference;
  relation: RelationAComparer;
  suivi: Reference | null;
  sigles: Provenance[];
  avant: { a: Reference; b: Reference; relation: RelationAComparer; sigles: Provenance[] } | null;
}
export interface Regard {
  admin: boolean;
  plantesMasquees: Set<number>;
  fichesMasquees: Set<number>;
}

/** Rend null si l'une des deux fiches n'existe pas, ou n'est pas visible pour l'appelant. */
export async function comparerDeuxFiches(d: DemandeDeComparaison, regard: Regard): Promise<ComparaisonRendue | null> {
  return withMysqlConnection(conn => comparerAvec(conn, d, regard));
}

async function comparerAvec(conn: PoolConnection, d: DemandeDeComparaison, regard: Regard): Promise<ComparaisonRendue | null> {
  const lues = new Map<string, Lu | null>();
  const lire = async (fiche: Reference): Promise<Lu | null> => {
    const cle = `${fiche.type}:${fiche.id}`;
    if (!lues.has(cle)) {
      const o: OptionsSousGraphe = { centre: { type: fiche.type as TypeComparable, id: fiche.id }, categories: [], sigles: [], profondeur: 1, developper: null, depuis: null, limite: 1, offset: 0, ...regard };
      const masquee = fiche.type === "plante" ? regard.plantesMasquees.has(fiche.id) : fiche.type === "article" && regard.fichesMasquees.has(fiche.id);
      lues.set(cle, !regard.admin && masquee ? null : await lireLeCentre(conn, o));
    }
    return lues.get(cle)!;
  };
  const cote = async (fiche: Reference, relation: RelationAComparer, sigles: Provenance[]): Promise<CoteLu | null> => {
    const lu = await lire(fiche);
    if (!lu) return null;
    const { nom, nature, adresse } = lu.centre;
    return { fiche: { ...fiche, nom, nature, adresse }, ...(await objetsRelies(conn, lu, relation, new Set(sigles), regard)) };
  };
  const [a, b] = [await cote(d.a, d.relation, d.sigles), await cote(d.b, d.relation, d.sigles)];
  if (!a || !b) return null;

  let suivi: SuiviCompare | null = null;
  if (d.suivi) {
    // L'objet suivi garde sa relation, même quand la comparaison en change.
    const sienne = d.suivi.type as RelationAComparer;
    const trouve = async (c: CoteLu, f: Reference) => (sienne === d.relation ? c : (await cote(f, sienne, d.sigles))!).objets.find(o => o.id === d.suivi!.id);
    const [da, db] = [await trouve(a, d.a), await trouve(b, d.b)];
    const nom = da?.nom ?? db?.nom ?? (await nomDuSuivi(conn, d.suivi, regard));
    suivi = { type: sienne, id: d.suivi.id, nom, adresse: nom === null ? null : (da?.adresse ?? db?.adresse ?? (sienne === "axe" ? null : adresseDUnObjet(sienne, d.suivi.id))), a: etatDUnCote(da), b: etatDUnCote(db) };
  }

  let avant = null;
  if (d.avant) {
    const [aa, ab] = [await cote(d.avant.a, d.avant.relation, d.avant.sigles), await cote(d.avant.b, d.avant.relation, d.avant.sigles)];
    if (aa && ab) avant = { a: aa, b: ab, relation: d.avant.relation, sigles: d.avant.sigles };
  }
  return comparer({ instantane: new Date().toISOString(), relation: d.relation, sigles: d.sigles, a, b, suivi, avant });
}

/** Le nom d'un objet suivi que ni a ni b ne porte ; null s'il n'existe pas ou n'est pas public. */
async function nomDuSuivi(conn: PoolConnection, s: Reference, regard: Regard): Promise<string | null> {
  if (!regard.admin && s.type === "article" && regard.fichesMasquees.has(s.id)) return null;
  if (!regard.admin && s.type === "énoncé" && !(await idsDesEnoncesPublics(conn, [s.id])).has(s.id)) return null;
  return (await lireNoms(conn, regard.admin, new Map([[s.type, new Set([s.id])]]))).get(`${s.type}:${s.id}`) ?? null;
}

async function objetsRelies(conn: PoolConnection, lu: Lu, relation: RelationAComparer, sigles: Set<Provenance>, regard: Regard): Promise<Pick<CoteLu, "objets" | "incomplet">> {
  const parId = new Map<number, { nom: string; adresse: string | null; lignes: LigneASourcer[] }>();
  const poser = (id: number, nom: string, adresse: string | null, l: LigneASourcer) => (parId.get(id) ?? parId.set(id, { nom, adresse, lignes: [] }).get(id)!).lignes.push(l);
  const lus = (cles: readonly string[]) => lu.groupes.filter(g => cles.some(c => designe(c, g.cle)));
  // L'appui d'un énoncé sur un article (N) suit la règle du lot S1, pas les sigles cochés.
  const garde = (l: LigneASourcer) => sigles.has(l.provenance) || l.table === "enonce_entree_liens";
  const siens = lus(GROUPES[lu.centre.type as TypeComparable][relation] ?? (relation === "article" ? [TRAITENT, ...COUPLES] : []));
  const parTemoin = relation === "article" && lu.centre.type !== "énoncé";
  for (const m of siens.flatMap(g => g.marques))
    for (const l of m.lignes) {
      if (!garde(l)) continue;
      if (!parTemoin) poser(Number(m.id), m.nom, m.adresse, l);
      else if (l.temoin !== null && lu.articles.has(l.temoin)) poser(l.temoin, lu.articles.get(l.temoin)!.titre || `article ${l.temoin}`, adresseDUnObjet("article", l.temoin), l);
    }

  const source = await sourcesDesLignes(conn, [...parId.values()].flatMap(o => o.lignes), lu.articles);
  // Un visiteur ne reçoit que des objets publics ; l'administration sait lesquels ne le sont pas.
  const publics = regard.admin && relation === "énoncé" ? await idsDesEnoncesPublics(conn, [...parId.keys()]) : null;
  const prive = (id: number) => (relation === "article" ? regard.fichesMasquees.has(id) : relation === "plante" ? regard.plantesMasquees.has(id) : publics !== null && !publics.has(id));
  const objets = [...parId].map(([id, o]): ObjetLu => {
    // Une notice qui rapporte trente couples a une source, pas trente ; un énoncé, celle de son pont.
    const sources = sourcesDistinctes(o.lignes, source);
    return { id, nom: o.nom, adresse: o.adresse, sigle: plusFort(o.lignes.map(l => l.provenance))!, sources, ...(prive(id) ? { prive: true as const } : {}) };
  });
  return { objets, incomplet: siens.some(g => g.plafonne) };
}
