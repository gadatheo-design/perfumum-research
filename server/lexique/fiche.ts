/**
 * Lot M1 : ce que les pages lisent du corpus — la liste, la fiche d'un mot, les noms d'une fiche du
 * site. Des fonctions pures : le corpus entre, la réponse sort. Un champ vide reste vide.
 */
import {
  type ChoseDesignee,
  type FicheDuMot,
  type LicenceDesMots,
  type LienDuMot,
  type ListeDesMots,
  type MotCourt,
  type MotDeLaListe,
  type NomDUneFiche,
  type TypeDObjetDesMots,
} from "../../shared/lexique";
import { adresseDUnObjet } from "../../shared/objets";
import { horsCorpus, type Corpus, type Terme } from "./corpus";

const TABLES: Readonly<Record<TypeDObjetDesMots, string>> = { plante: "plants", matière: "raw_materials" };
const uniques = <T>(liste: T[]): T[] => [...new Set(liste)];

export const motCourt = (c: Corpus, t: Terme): MotCourt => ({
  cle: t.cle,
  forme: t.forme,
  langue: { code: t.langue, nom: c.langues[t.langue] },
  ecriture: t.ecriture,
  translitteration: t.translitteration,
});
const motDeLaListe = (c: Corpus, t: Terme): MotDeLaListe => ({ ...motCourt(c, t), facettes: uniques(t.sens.flatMap(s => s.facettes)), groupe: t.cas });
const designees = (t: Terme): string[] => uniques(t.sens.flatMap(s => (s.designe ? [s.designe] : [])));

const licenceCourte = ({ licence: { nom, url, auteur } }: Corpus): LicenceDesMots => ({ nom, url, auteur });

export const listeDesMots = (c: Corpus): ListeDesMots => ({
  mots: c.termes.map(t => motDeLaListe(c, t)),
  facettes: c.facettes,
  nombres: {
    mots: c.termes.length,
    langues: new Set(c.termes.map(t => t.langue)).size,
    ecritures: new Set(c.termes.map(t => t.ecriture)).size,
    sources: c.sources.length,
  },
  consulteLe: c.consulte_le,
  avertissement: c.avertissement,
  licence: { ...licenceCourte(c), couvre: c.licence.couvre, neCouvrePas: c.licence.ne_couvre_pas, citer: c.licence.citer },
});

/** La fiche du site que porte un identifiant « plants:12 », ou null. */
export function ficheDuSite(site: string | null | undefined): { type: TypeDObjetDesMots; id: number } | null {
  const [table, id] = (site ?? "").split(":");
  const type = (Object.keys(TABLES) as TypeDObjetDesMots[]).find(t => TABLES[t] === table);
  return type ? { type, id: Number(id) } : null;
}

/** Les plantes du site que ce mot désigne : à croiser avec les fiches masquées avant d'y mener. */
export const plantesDuMot = (c: Corpus, cle: string): number[] => {
  const designe = new Set(c.termes.find(t => t.cle === cle)?.sens.map(s => s.designe));
  return c.entites.filter(e => designe.has(e.id)).flatMap(e => {
    const f = ficheDuSite(e.identifiants.site);
    return f?.type === "plante" ? [f.id] : [];
  });
};

/** La fiche d'un mot, ou null s'il n'est pas au corpus. `sansPage` : les plantes où ne pas mener. */
export function lireUnMot(c: Corpus, cle: string, sansPage: ReadonlySet<number> = new Set()): FicheDuMot | null {
  const t = c.termes.find(x => x.cle === cle);
  if (!t) return null;
  const parCle = new Map(c.termes.map(x => [x.cle, x]));
  const chose = (id: string): ChoseDesignee => {
    const e = c.entites.find(x => x.id === id)!;
    const f = ficheDuSite(e.identifiants.site);
    return {
      id,
      nom: e.nom,
      classe: e.classe,
      adresse: f && !(f.type === "plante" && sansPage.has(f.id)) ? adresseDUnObjet(f.type, f.id) : null,
      plante: f?.type === "plante" && !sansPage.has(f.id) ? f.id : null,
      gbif: e.identifiants.gbif ?? null,
      qid: e.identifiants.qid ?? null,
    };
  };
  const liens: LienDuMot[] = c.relations.flatMap(r => {
    if (r.de !== cle && r.vers !== cle) return [];
    const autre = r.de === cle ? r.vers : r.de;
    const mot = parCle.get(autre);
    return [
      {
        sens: r.de === cle ? ("sortant" as const) : ("entrant" as const),
        type: r.type,
        statut: r.statut,
        autre: mot ? { mot: motCourt(c, mot) } : (horsCorpus(autre) ?? { precision: null, forme: autre }),
        source: r.source,
        note: r.note,
      },
    ];
  });
  liens.sort((a, b) => Number(a.sens === "entrant") - Number(b.sens === "entrant"));
  const choses = new Set(designees(t));
  const passages = c.attestations.filter(a => a.terme === cle);
  const mesures = c.mesures.filter(m => m.cible === cle);
  const citees = uniques([...t.sens, ...t.formes, ...passages, ...liens, ...mesures].map(x => x.source));
  return {
    ...motDeLaListe(c, t),
    licence: licenceCourte(c),
    note: t.note,
    prudence: t.prudence,
    relecture: t.relecture,
    sens: t.sens.map(s => ({ definition: s.definition, original: s.original ?? null, originalExtrait: s.original_extrait === true, facettes: s.facettes, source: s.source, lieu: s.lieu, designe: s.designe ? chose(s.designe) : null })),
    formes: t.formes,
    passages: passages.map(a => ({ texte: a.texte, langue: a.langue, traduction: a.traduction || null, traductionPar: a.traduction_par || null, reference: a.reference, source: a.source })),
    liens,
    memesChoses: c.termes.filter(x => x.cle !== cle && designees(x).some(d => choses.has(d))).map(x => motCourt(c, x)),
    mesures: mesures.map(m => ({
      recherche: m.recherche,
      travaux: m.travaux,
      sansNomLatin: m.sans_nom_latin,
      humaines: m.humaines,
      contenu: m.contenu,
      homonymes: m.homonymes,
      source: m.source,
      date: m.date,
    })),
    sources: citees.map(id => {
      const s = c.sources.find(x => x.id === id)!;
      return { id, court: s.court, reference: s.reference, url: s.url ?? null, licence: s.licence, lecture: s.lecture, genre: s.genre };
    }),
  };
}

/** Les mots qui désignent cette fiche du site, dans l'ordre du corpus. */
export function motsDeLObjet(c: Corpus, type: TypeDObjetDesMots, id: number): NomDUneFiche[] {
  const ici = new Set(c.entites.filter(e => e.identifiants.site === `${TABLES[type]}:${id}`).map(e => e.id));
  if (!ici.size) return [];
  const nomDe = new Map(c.entites.map(e => [e.id, e.nom]));
  const courtDe = new Map(c.sources.map(s => [s.id, s.court]));
  return c.termes
    .filter(t => designees(t).some(d => ici.has(d)))
    .map(t => ({
      ...motCourt(c, t),
      designeAussi: designees(t).filter(d => !ici.has(d)).map(d => nomDe.get(d)!),
      sources: uniques(t.sens.filter(s => s.designe && ici.has(s.designe)).map(s => courtDe.get(s.source)!)),
      relecture: t.relecture.etat,
    }));
}
