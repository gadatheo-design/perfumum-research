/**
 * Lot X1, parcours 1 : comparer deux fiches par une relation (exploration.comparer). Des fonctions pures :
 * le serveur lit les deux côtés, déjà filtrés pour l'appelant, et tout se compte ici, sans aucun plafond.
 * L'absence d'une ligne n'est jamais dite autrement que par ABSENCE_D_UN_COUPLE.
 */
import type { SourceDeLigne } from "./dessin/spec";
import type { Reference, RelationAComparer } from "./exploration";
import { comparerNaturel } from "./ordreNaturel";
import { ABSENCE_D_UN_COUPLE, PHRASE_DE_LA_COMPARAISON } from "./phrases";
import { PROVENANCES, type Provenance } from "./provenance";

export const UNITE: Record<RelationAComparer, string> = { "molécule": "identifiants de molécules", article: "notices", "énoncé": "énoncés" };

/** Une fiche comparée, et les objets que la relation lui relie, sans plafond. */
export interface CoteLu {
  fiche: Reference & { nom: string; nature: string; adresse: string };
  objets: ObjetLu[];
}
export interface ObjetLu {
  id: number;
  nom: string;
  adresse: string | null;
  sigle: Provenance;
  sources: SourceDeLigne[];
  /** Administration : l'objet n'est pas public. */
  prive?: true;
}

export interface CoteCompare {
  fiche: CoteLu["fiche"];
  total: number;
  parSigle: Partial<Record<Provenance, number>>;
  /** Un objet compte une fois par source qui le porte : la somme peut dépasser le total. */
  parSource: Array<{ source: string; n: number }>;
  identifiants: Array<{ id: number; nom: string; sigle: Provenance; sources: string[] }>;
}

export type EtatDUnCote = { present: true; sigle: Provenance; sources: SourceDeLigne[] } | { present: false; phrase: string };

export interface ObjetCompare {
  type: string;
  id: number;
  nom: string;
  adresse: string | null;
  /** Administration : l'objet n'est pas public ; il ne se suit pas, l'adresse ne pourrait pas le porter. */
  prive?: true;
  a: EtatDUnCote;
  b: EtatDUnCote;
}

export interface SuiviCompare {
  type: string;
  id: number;
  /** null : l'objet n'existe pas, ou n'est pas public. */
  nom: string | null;
  adresse: string | null;
  a: EtatDUnCote;
  b: EtatDUnCote;
}

export interface DifferenceDeComparaison {
  /** Ce qui a changé : « b a changé : 12 → 15 ». */
  pourquoi: string[];
  /** Faux quand la relation a changé : les identifiants ne sont plus de la même sorte. */
  comparable: boolean;
  entres: Array<{ id: number; nom: string; raison: string }>;
  sortis: Array<{ id: number; nom: string; raison: string }>;
  communs: { avant: number; apres: number };
  union: { avant: number; apres: number };
}

export interface ComparaisonRendue {
  phrase: string;
  instantane: string;
  relation: RelationAComparer;
  unite: string;
  perimetre: string;
  a: CoteCompare;
  b: CoteCompare;
  communs: ObjetCompare[];
  union: number;
  /** « 3 sur 204 distincts (141 + 66 − 3) ». */
  rapport: string;
  suivi: SuiviCompare | null;
  difference: DifferenceDeComparaison | null;
}

export const perimetreDe = (sigles: readonly Provenance[]): string => {
  const lus = PROVENANCES.filter(s => s !== "D" && sigles.includes(s));
  return lus.length ? `lignes ${lus.join(", ")}, sans les couches calculées` : "aucun sigle choisi : aucune ligne lue";
};

export const etatDUnCote = (o: ObjetLu | undefined): EtatDUnCote => (o ? { present: true, sigle: o.sigle, sources: o.sources } : { present: false, phrase: ABSENCE_D_UN_COUPLE });

const parId = (c: CoteLu) => new Map(c.objets.map(o => [o.id, o]));

function compter(c: CoteLu): CoteCompare {
  const parSigle: CoteCompare["parSigle"] = {};
  const parSource = new Map<string, number>();
  const ranges = [...parId(c).values()].sort((x, y) => comparerNaturel(x.nom, y.nom) || x.id - y.id);
  const identifiants = ranges.map(o => {
    const sources = [...new Set(o.sources.map(s => s.source))];
    parSigle[o.sigle] = (parSigle[o.sigle] ?? 0) + 1;
    for (const s of sources) parSource.set(s, (parSource.get(s) ?? 0) + 1);
    return { id: o.id, nom: o.nom, sigle: o.sigle, sources };
  });
  return { fiche: c.fiche, total: identifiants.length, parSigle, parSource: [...parSource].map(([source, n]) => ({ source, n })).sort((x, y) => y.n - x.n || comparerNaturel(x.source, y.source)), identifiants };
}

export interface EntreeDeComparaison {
  instantane: string;
  relation: RelationAComparer;
  sigles: readonly Provenance[];
  a: CoteLu;
  b: CoteLu;
  suivi: SuiviCompare | null;
  /** La comparaison d'avant, relue par le serveur : ses deux côtés, sa relation, ses sigles. */
  avant?: { a: CoteLu; b: CoteLu; relation: RelationAComparer; sigles: readonly Provenance[] } | null;
}

export function comparer(e: EntreeDeComparaison): ComparaisonRendue {
  const [a, b] = [parId(e.a), parId(e.b)];
  const communs = [...a.values()]
    .filter(o => b.has(o.id))
    .sort((x, y) => comparerNaturel(x.nom, y.nom) || x.id - y.id)
    .map((o): ObjetCompare => ({ type: e.relation, id: o.id, nom: o.nom, adresse: o.adresse, ...(o.prive ? { prive: true as const } : {}), a: etatDUnCote(o), b: etatDUnCote(b.get(o.id)) }));
  const union = a.size + b.size - communs.length;
  return {
    phrase: PHRASE_DE_LA_COMPARAISON,
    instantane: e.instantane,
    relation: e.relation,
    unite: UNITE[e.relation],
    perimetre: perimetreDe(e.sigles),
    a: compter(e.a),
    b: compter(e.b),
    communs,
    union,
    rapport: `${communs.length} sur ${union} distincts (${a.size} + ${b.size} − ${communs.length})`,
    suivi: e.suivi,
    difference: e.avant ? comparerAvant({ ...e, avant: e.avant }, new Set(communs.map(o => o.id)), union) : null,
  };
}

function comparerAvant(e: EntreeDeComparaison & { avant: NonNullable<EntreeDeComparaison["avant"]> }, communs: Set<number>, union: number): DifferenceDeComparaison | null {
  const { avant } = e;
  const pourquoi: string[] = [];
  for (const cote of ["a", "b"] as const) if (avant[cote].fiche.id !== e[cote].fiche.id) pourquoi.push(`${cote} a changé : ${avant[cote].fiche.id} → ${e[cote].fiche.id}`);
  const comparable = avant.relation === e.relation;
  if (!comparable) pourquoi.push(`la relation a changé : ${UNITE[avant.relation]} → ${UNITE[e.relation]}`);
  if (perimetreDe(avant.sigles) !== perimetreDe(e.sigles)) pourquoi.push(`le périmètre a changé : ${perimetreDe(avant.sigles)} → ${perimetreDe(e.sigles)}`);
  if (!pourquoi.length) return null;
  const [aa, ab] = [parId(avant.a), parId(avant.b)];
  const anciens = new Set([...aa.keys()].filter(id => ab.has(id)));
  const comptes = { communs: { avant: anciens.size, apres: communs.size }, union: { avant: aa.size + ab.size - anciens.size, apres: union } };
  if (!comparable) return { pourquoi, comparable, entres: [], sortis: [], ...comptes };
  const [a, b] = [parId(e.a), parId(e.b)];
  /** De quel côté la ligne manque. */
  const manque = (id: number, ca: CoteLu, cb: CoteLu, ma: Map<number, ObjetLu>, mb: Map<number, ObjetLu>) =>
    [ma.has(id) ? null : ca.fiche.nom, mb.has(id) ? null : cb.fiche.nom].filter(Boolean).map(nom => `${nom} : ${ABSENCE_D_UN_COUPLE}`).join(" ; ");
  const ranger = (l: Array<{ id: number; nom: string; raison: string }>) => l.sort((x, y) => comparerNaturel(x.nom, y.nom) || x.id - y.id);
  return {
    pourquoi,
    comparable,
    entres: ranger([...communs].filter(id => !anciens.has(id)).map(id => ({ id, nom: a.get(id)!.nom, raison: `une ligne de chaque côté ; avant, ${manque(id, avant.a, avant.b, aa, ab)}` }))),
    sortis: ranger([...anciens].filter(id => !communs.has(id)).map(id => ({ id, nom: aa.get(id)!.nom, raison: manque(id, e.a, e.b, a, b) }))),
    ...comptes,
  };
}
