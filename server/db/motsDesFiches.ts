/**
 * Lot X1, parcours 3 : ce que l'explorateur lit du corpus des mots (server/lexique/), croisé avec la base.
 * Le corpus dit qu'un mot peut désigner une chose, et quelle fiche du site elle a ; la base dit comment la
 * fiche se nomme, sa nature, et si elle est masquée. Un mot n'est pas une plante : il n'entre dans aucun
 * compte de la base, et chaque chemin se dit. Lecture seule ; sans le corpus, rien.
 *
 * Une plante masquée n'est atteinte par aucun mot, administration comprise.
 */
import type { PoolConnection } from "mysql2/promise";
import { chercherDesMots } from "../lexique/chercher";
import { corpusDesMots, type Corpus } from "../lexique/corpus";
import { ficheDuSite, motsDeLObjet } from "../lexique/fiche";
import { ouRien } from "./enoncesPublics";
import { etHorsPlantesMasqueesTexte } from "./plantesMasquees";
import { RAISONS_PAR_L_ECRITURE, type ChoseQuUnMotDesigne, type FicheOuverteParUnMot, type MotsDUneVoie, type MotsTrouves, type TypeDObjetDesMots } from "../../shared/lexique";
import { adresseDUnObjet, libelleDUnObjet, niveauDUnePlante } from "../../shared/objets";

type Ligne = Record<string, any>;
const lignes = async (conn: PoolConnection, sql: string, params: unknown[]): Promise<Ligne[]> => (await conn.query(sql, params))[0] as Ligne[];

const fiche = (type: TypeDObjetDesMots, r: Ligne): FicheOuverteParUnMot => ({
  type,
  id: Number(r.id),
  nom: String(r.name),
  nature: type === "plante" ? niveauDUnePlante(r.nature) : libelleDUnObjet("matière"),
  adresse: adresseDUnObjet(type, Number(r.id))!,
});

async function lirePlantes(conn: PoolConnection, ids: number[]): Promise<Map<number, FicheOuverteParUnMot>> {
  if (!ids.length) return new Map();
  const lues = await lignes(conn, `SELECT p.id, p.name, p.nature FROM plants p WHERE p.id IN (?)${await etHorsPlantesMasqueesTexte("p.id")}`, [ids]);
  return new Map(lues.map(r => [Number(r.id), fiche("plante", r)]));
}

/** Les fiches du site que le corpus nomme, par type. */
const fichesDuCorpus = (c: Corpus, type: TypeDObjetDesMots): number[] => [...new Set(c.entites.flatMap(e => {
  const f = ficheDuSite(e.identifiants.site);
  return f?.type === type ? [f.id] : [];
}))];

/** Les mots que l'écriture de cette graphie fait trouver, et ce que chacun peut désigner ; undefined sans le corpus. */
export async function motsQuiPortent(conn: PoolConnection, q: string): Promise<MotsTrouves | undefined> {
  const c = corpusDesMots().corpus;
  if (!c) return undefined;
  const groupes = chercherDesMots(c, q);
  const parEcriture = groupes.filter(g => RAISONS_PAR_L_ECRITURE.includes(g.raison));
  const trouves = parEcriture.flatMap(g => g.resultats.map(r => ({ ...r.mot, raison: g.raison, precision: r.precision })));
  const entites = new Map(c.entites.map(e => [e.id, e]));
  const choses = new Map(trouves.map(m => [m.cle, [...new Set(c.termes.find(t => t.cle === m.cle)!.sens.flatMap(s => (s.designe ? [s.designe] : [])))]]));
  const sites = [...new Set([...choses.values()].flat())].flatMap(id => ficheDuSite(entites.get(id)!.identifiants.site) ?? []);
  const idsDe = (type: TypeDObjetDesMots) => sites.filter(s => s.type === type).map(s => s.id);
  const preparations = idsDe("matière").length ? await lignes(conn, "SELECT id, name, plant_id FROM raw_materials WHERE id IN (?)", [idsDe("matière")]) : [];
  const plantes = await lirePlantes(conn, [...idsDe("plante"), ...preparations.flatMap(r => (r.plant_id ? [Number(r.plant_id)] : []))]);
  const chose = (id: string): ChoseQuUnMotDesigne => {
    const e = entites.get(id)!;
    const site = ficheDuSite(e.identifiants.site);
    const preparation = site?.type === "matière" ? preparations.find(r => Number(r.id) === site.id) : undefined;
    return {
      nom: e.nom,
      classe: e.classe,
      fiche: site?.type === "plante" ? plantes.get(site.id) ?? null : preparation ? fiche("matière", preparation) : null,
      issueDe: preparation?.plant_id ? plantes.get(Number(preparation.plant_id)) ?? null : null,
    };
  };
  return {
    mots: trouves.map(m => ({ ...m, designe: choses.get(m.cle)!.map(chose) })),
    autres: groupes.filter(g => !RAISONS_PAR_L_ECRITURE.includes(g.raison)).reduce((t, g) => t + g.resultats.length, 0),
  };
}

/**
 * Les mots autour d'une fiche plante, par trois voies : ceux qui peuvent la désigner, ceux d'une préparation
 * qui en est issue, ceux de la fiche à laquelle elle est rattachée (dans les deux sens, un seul pas).
 */
export async function motsDUnePlante(conn: PoolConnection, centre: { id: number; nom: string; nature?: string | null }): Promise<MotsDUneVoie[]> {
  const c = corpusDesMots().corpus;
  if (!c) return [];
  const avecMots = (type: TypeDObjetDesMots, fiches: Iterable<FicheOuverteParUnMot>) => [...fiches].map(par => ({ par, mots: motsDeLObjet(c, type, par.id) })).filter(p => p.mots.length > 0);
  const elle = fiche("plante", { id: centre.id, name: centre.nom, nature: centre.nature });
  const deCorpus = { plante: fichesDuCorpus(c, "plante"), matière: fichesDuCorpus(c, "matière") };
  const preparations = deCorpus.matière.length ? await lignes(conn, "SELECT id, name FROM raw_materials WHERE plant_id = ? AND id IN (?) ORDER BY id", [centre.id, deCorpus.matière]) : [];
  const rattachees = await ouRien(() => lignes(conn, "SELECT plant_id, espece_id FROM plante_rattachements WHERE plant_id = ? OR espece_id = ?", [centre.id, centre.id]), []);
  const autres = [...new Set(rattachees.flatMap(r => [Number(r.plant_id), Number(r.espece_id)]))].filter(id => id !== centre.id && deCorpus.plante.includes(id)).sort((a, b) => a - b);
  const lues = await lirePlantes(conn, autres);
  const voies: MotsDUneVoie[] = [
    { voie: "fiche", parts: avecMots("plante", [elle]) },
    { voie: "préparation", parts: avecMots("matière", preparations.map(r => fiche("matière", r))) },
    { voie: "rattachement", parts: avecMots("plante", autres.flatMap(id => lues.get(id) ?? [])) },
  ];
  return voies.filter(v => v.parts.length > 0);
}
