/**
 * Lot X1, parcours 1 : exploration.comparer. Lecture seule. Chaque côté est lu comme l'explorateur lit une
 * fiche plante (lirePlante, server/db/sousGraphe.ts), sans plafond, avec les mêmes règles de visibilité ;
 * les comptes se font dans shared/comparer.ts. Aucune couche calculée n'y entre.
 *
 *   - molécule : les molécules que la fiche contient (plant_molecules, couples de litterature_liens) ;
 *   - article : les notices reliées à la fiche (« traite de ») et celles qui rapportent un de ses couples ;
 *   - énoncé : les énoncés reliés à la fiche par un pont.
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { idsDesEnoncesPublics } from "./enoncesPublics";
import { lireNoms } from "./relationsVoisines";
import { sourcesDesLignes, sourcesDistinctes, type LigneASourcer } from "./sourcesDesLignes";
import { lirePlante, type Lu, type OptionsSousGraphe } from "./sousGraphe";
import { comparer, etatDUnCote, type ComparaisonRendue, type CoteLu, type ObjetLu, type SuiviCompare } from "../../shared/comparer";
import { GROUPE_DES_ENONCES, plusFort } from "../../shared/dessin/etat";
import type { Reference, RelationAComparer } from "../../shared/exploration";
import { adresseDUnObjet } from "../../shared/objets";
import type { Provenance } from "../../shared/provenance";

const MOLECULES = "contient:sortant:molécule";
const TRAITENT = "traite_de:entrant:article";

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
  const lues = new Map<number, Lu | null>();
  const lire = async (id: number): Promise<Lu | null> => {
    if (!lues.has(id)) {
      const o: OptionsSousGraphe = { centre: { type: "plante", id }, categories: [], sigles: [], profondeur: 1, developper: null, depuis: null, limite: 1, offset: 0, ...regard };
      lues.set(id, !regard.admin && regard.plantesMasquees.has(id) ? null : await lirePlante(conn, o));
    }
    return lues.get(id)!;
  };
  const cote = async (fiche: Reference, relation: RelationAComparer, sigles: Provenance[]): Promise<CoteLu | null> => {
    const lu = await lire(fiche.id);
    if (!lu) return null;
    const { nom, nature, adresse } = lu.centre;
    return { fiche: { ...fiche, nom, nature, adresse }, objets: await objetsRelies(conn, lu, relation, new Set(sigles), regard) };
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
    suivi = { type: sienne, id: d.suivi.id, nom, adresse: nom === null ? null : adresseDUnObjet(sienne, d.suivi.id), a: etatDUnCote(da), b: etatDUnCote(db) };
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

async function objetsRelies(conn: PoolConnection, lu: Lu, relation: RelationAComparer, sigles: Set<Provenance>, regard: Regard): Promise<ObjetLu[]> {
  const parId = new Map<number, { nom: string; lignes: LigneASourcer[] }>();
  const poser = (id: number, nom: string, l: LigneASourcer) => (parId.get(id) ?? parId.set(id, { nom, lignes: [] }).get(id)!).lignes.push(l);
  const marques = (cle: string) => lu.groupes.find(g => g.cle === cle)?.marques ?? [];
  const titre = (id: number) => lu.articles.get(id)?.titre || `article ${id}`;
  if (relation === "article") {
    for (const l of marques(TRAITENT).flatMap(m => m.lignes)) if (l.temoin !== null && sigles.has(l.provenance)) poser(l.temoin, titre(l.temoin), l);
    for (const l of marques(MOLECULES).flatMap(m => m.lignes)) if (l.temoin !== null && lu.articles.has(l.temoin) && sigles.has(l.provenance)) poser(l.temoin, titre(l.temoin), l);
  } else for (const m of marques(relation === "énoncé" ? GROUPE_DES_ENONCES : MOLECULES)) for (const l of m.lignes) if (sigles.has(l.provenance)) poser(Number(m.id), m.nom, l);

  const source = await sourcesDesLignes(conn, [...parId.values()].flatMap(o => o.lignes), lu.articles);
  // Un visiteur ne reçoit que des objets publics ; l'administration sait lesquels ne le sont pas.
  const publics = regard.admin && relation === "énoncé" ? await idsDesEnoncesPublics(conn, [...parId.keys()]) : null;
  const prive = (id: number) => (relation === "article" ? regard.fichesMasquees.has(id) : publics !== null && !publics.has(id));
  return [...parId].map(([id, o]) => {
    // Une notice qui rapporte trente couples a une source, pas trente ; un énoncé, celle de son pont.
    const sources = sourcesDistinctes(o.lignes, source);
    return { id, nom: o.nom, adresse: adresseDUnObjet(relation, id), sigle: plusFort(o.lignes.map(l => l.provenance))!, sources, ...(prive(id) ? { prive: true as const } : {}) };
  });
}
