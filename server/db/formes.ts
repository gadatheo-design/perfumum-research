/**
 * Lot X1 : les noms relevés d'un objet, et les fiches plante peut-être équivalentes. Lecture seule.
 *
 * Chaque forme garde la colonne où elle se lit. Ne sont lus ni text_fragments, ni perfumum_manuscripts,
 * ni le pilote des termes, ni les glossaires : leur tri n'est pas fait (docs/RAPPORT-LOT-X1.md).
 */
import type { PoolConnection } from "mysql2/promise";
import { LATIN_SCIENTIFIQUE, LANGUE_NON_RENSEIGNEE, forme, listeDeTextes, nomLatinSansAuteur, type Forme } from "../../shared/formes";
import type { MarqueBrute } from "../../shared/dessin/assembler";
import { adresseDUnObjet } from "../../shared/objets";
import { comparerNaturel } from "../../shared/ordreNaturel";
import { nomsEcritsDesEnonces, ouRien, type CentreDesEnonces } from "./enoncesPublics";
import { COLLATION_NATURELLE, motifCommencePar, motifContient } from "./ordreNaturel";

type Ligne = Record<string, any>;
const lire = async (conn: PoolConnection, sql: string, params: unknown[] = []) => (await conn.query(sql, params))[0] as Ligne[];
const texte = (v: unknown) => String(v ?? "").trim();

/** Formes rendues au plus ; le total les compte toutes. */
export const FORMES_MAX = 400;
export const bornerLesFormes = (l: Forme[]) => ({ total: l.length, lues: l.slice(0, FORMES_MAX) });
export const phraseDesFormes = (n: number) => (n ? `${n} graphie${n > 1 ? "s" : ""} relevée${n > 1 ? "s" : ""} dans la base ; écriture détectée, langue donnée seulement si la colonne la dit.` : "aucun nom relevé");

/** Le sujet ou l'objet écrit des énoncés publics dont un pont accepté vise la fiche. */
async function formesDesEnonces(conn: PoolConnection, type: CentreDesEnonces, id: number): Promise<Forme[]> {
  return (await ouRien(() => nomsEcritsDesEnonces(conn, type, id), [])).map(e =>
    forme(e.texte, LANGUE_NON_RENSEIGNEE, `énoncé ${e.cle}, ${e.champ} écrit`, { type: "énoncé", id: e.id, adresse: adresseDUnObjet("énoncé", e.id) })
  );
}

export async function formesDUnePlante(conn: PoolConnection, p: Ligne): Promise<Forme[]> {
  const id = Number(p.id);
  const preparations = await lire(conn, "SELECT id, name FROM raw_materials WHERE plant_id = ? ORDER BY id", [id]);
  return [
    ...(texte(p.name) ? [forme(texte(p.name), LANGUE_NON_RENSEIGNEE, "nom de la fiche")] : []),
    ...(texte(p.latin_name) ? [forme(texte(p.latin_name), LATIN_SCIENTIFIQUE, "nom latin de la fiche")] : []),
    ...listeDeTextes(p.synonyms).map(s => forme(s, LATIN_SCIENTIFIQUE, "synonyme, import botanique")),
    ...preparations.filter(r => texte(r.name)).map(r => forme(texte(r.name), LANGUE_NON_RENSEIGNEE, "nom d'une préparation de la fiche", { type: "matière", id: Number(r.id), adresse: adresseDUnObjet("matière", Number(r.id)) })),
    ...(await formesDesEnonces(conn, "plante", id)),
  ];
}

export async function formesDUneMolecule(conn: PoolConnection, m: Ligne): Promise<Forme[]> {
  return [
    ...(texte(m.name) ? [forme(texte(m.name), LANGUE_NON_RENSEIGNEE, "nom de la fiche")] : []),
    ...(texte(m.name_en) ? [forme(texte(m.name_en), "anglais", "nom anglais de la fiche")] : []),
    ...listeDeTextes(m.pubchem_synonyms).map(s => forme(s, LANGUE_NON_RENSEIGNEE, "synonyme, PubChem")),
    ...(await formesDesEnonces(conn, "molécule", Number(m.id))),
  ];
}

// ——— Les fiches peut-être équivalentes (D) ———

export interface LigneDeCouple {
  plante: number;
  molecule: number;
  source: string;
  notice: number | null;
}

/** Les couples de ces plantes, dans les deux tables ; une notice hors de vue n'est pas lue. */
export async function couplesDesPlantes(conn: PoolConnection, plantes: number[], noticesHors: ReadonlySet<number>): Promise<LigneDeCouple[]> {
  if (!plantes.length) return [];
  const composition = await lire(conn, "SELECT plant_id, molecule_id, source FROM plant_molecules WHERE plant_id IN (?)", [plantes]);
  const liens = await ouRien(
    () => lire(conn, "SELECT entite_id, entite_id2, source, bibliography_entry_id FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé') AND entite_id IN (?)", [plantes]),
    []
  );
  return [
    ...composition.map(r => ({ plante: Number(r.plant_id), molecule: Number(r.molecule_id), source: texte(r.source) || "sans source écrite", notice: null })),
    ...liens
      .filter(r => !noticesHors.has(Number(r.bibliography_entry_id)))
      .map(r => ({ plante: Number(r.entite_id), molecule: Number(r.entite_id2), source: `littérature${texte(r.source) ? ` (${texte(r.source)})` : ""}`, notice: Number(r.bibliography_entry_id) })),
  ];
}

const comparable = (nom: string | null) => nomLatinSansAuteur(nom)?.toLowerCase() ?? null;
const COLONNES = "id, name, latin_name, synonyms, wikidata_qid, nature";

/**
 * Les fiches que leurs noms ou leur QID rapprochent du centre, et rien de plus : ni fusion, ni redirection.
 * Une fiche déjà rattachée au centre (espèce, matière, variété) n'en est pas : ce lien-là est décidé.
 */
export async function fichesEquivalentes(conn: PoolConnection, centre: Ligne, o: { plantesHors: ReadonlySet<number>; fichesHors: ReadonlySet<number> }): Promise<MarqueBrute[]> {
  const id = Number(centre.id);
  const nu = nomLatinSansAuteur(centre.latin_name);
  const qid = texte(centre.wikidata_qid) || null;
  if (!nu && !qid) return [];
  const visibles = (l: Ligne[]) => l.filter(r => !o.plantesHors.has(Number(r.id)));
  const parDebut = async (noms: string[]): Promise<Ligne[]> =>
    noms.length ? visibles(await lire(conn, `SELECT ${COLONNES} FROM plants WHERE ${noms.map(() => `latin_name COLLATE ${COLLATION_NATURELLE} LIKE ?`).join(" OR ")}`, noms.map(motifCommencePar))) : [];

  // Celles qui portent le même nom latin : leurs synonymes valent pour ce nom, et la fiche qui les déclare est nommée.
  const memeNom = nu ? (await parDebut([nu])).filter(r => comparable(r.latin_name) === nu.toLowerCase()) : [];
  const declarants = [centre, ...memeNom.filter(r => Number(r.id) !== id)];
  const declares = new Map<string, Array<{ fiche: Ligne; synonyme: string }>>();
  if (nu)
    for (const fiche of declarants)
      for (const synonyme of listeDeTextes(fiche.synonyms)) {
        const cle = comparable(synonyme);
        if (cle && cle !== nu.toLowerCase()) (declares.get(cle) ?? declares.set(cle, []).get(cle)!).push({ fiche, synonyme });
      }
  const parSynonyme = (await parDebut([...new Set([...declares.values()].flat().map(d => nomLatinSansAuteur(d.synonyme)!))])).filter(r => declares.has(comparable(r.latin_name) ?? ""));
  const quiDeclarent = nu
    ? visibles(await lire(conn, `SELECT ${COLONNES} FROM plants WHERE CAST(synonyms AS CHAR) COLLATE ${COLLATION_NATURELLE} LIKE ?`, [motifContient(nu)])).filter(r => comparable(r.latin_name) !== nu.toLowerCase() && listeDeTextes(r.synonyms).some(s => comparable(s) === nu.toLowerCase()))
    : [];
  const memeQid = qid ? visibles(await lire(conn, `SELECT ${COLONNES} FROM plants WHERE wikidata_qid = ?`, [qid])) : [];

  const candidates = new Map([...memeNom, ...parSynonyme, ...quiDeclarent, ...memeQid].map(r => [Number(r.id), r]));
  candidates.delete(id);
  for (const r of await ouRien(() => lire(conn, "SELECT plant_id, espece_id FROM plante_rattachements WHERE plant_id = ? OR espece_id = ?", [id, id]), [])) for (const x of [r.plant_id, r.espece_id]) candidates.delete(Number(x));
  if (!candidates.size) return [];

  const couples = await couplesDesPlantes(conn, [id, ...candidates.keys()], o.fichesHors);
  const de = (plante: number) => {
    const siens = couples.filter(c => c.plante === plante);
    const parMolecule = new Map<number, Set<string>>();
    for (const c of siens) (parMolecule.get(c.molecule) ?? parMolecule.set(c.molecule, new Set()).get(c.molecule)!).add(c.source);
    return { parMolecule, notices: new Set(siens.flatMap(c => (c.notice === null ? [] : [c.notice]))) };
  };
  const ici = de(id);
  const nommer = (r: Ligne) => `${texte(r.name)} (${r.id})`;
  return [...candidates.values()].map((r): MarqueBrute => {
    const autre = Number(r.id);
    const la = de(autre);
    const communes = [...ici.parMolecule.keys()].filter(m => la.parMolecule.has(m));
    const parSource = new Map<string, [number, number]>();
    for (const m of communes)
      for (const [rang, cote] of [ici, la].entries())
        for (const s of cote.parMolecule.get(m)!) (parSource.get(s) ?? parSource.set(s, [0, 0]).get(s)!)[rang]++;
    const temoins = [...ici.notices].filter(n => la.notices.has(n)).length;
    const cle = comparable(r.latin_name);
    const synonymie = [
      ...(nu && cle === nu.toLowerCase() ? [`même nom latin, « ${nu} »`] : []),
      ...(cle ? (declares.get(cle) ?? []).map(d => `« ${d.synonyme} » est déclaré synonyme par la fiche ${nommer(d.fiche)}`) : []),
      ...(nu ? listeDeTextes(r.synonyms).filter(s => cle !== nu.toLowerCase() && comparable(s) === nu.toLowerCase()).map(s => `« ${s} » est déclaré synonyme par la fiche ${nommer(r)}`) : []),
    ];
    const sien = texte(r.wikidata_qid) || null;
    const manque = [...(qid ? [] : ["QID absent de cette fiche"]), ...(sien ? [] : ["QID absent de l'autre fiche"]), "source taxonomique non citée", "décision non prise"];
    return {
      type: "plante",
      id: autre,
      nom: texte(r.name) || `plante ${autre}`,
      adresse: adresseDUnObjet("plante", autre),
      dansLaVue: false,
      rang: -communes.length,
      details: [
        { cle: "synonymie", libelle: "synonymie déclarée", valeur: synonymie.join(" ; ") || "aucune" },
        { cle: "qid", libelle: "QID", valeur: qid && sien ? (qid === sien ? `identiques (${qid})` : `différents (${qid} ici, ${sien} là)`) : `${qid ?? "absent"} ici, ${sien ?? "absent"} là` },
        {
          cle: "molecules",
          libelle: "molécules communes",
          valeur: `${communes.length}${communes.length ? ` — ${[...parSource].sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1] || comparerNaturel(a[0], b[0])).slice(0, 6).map(([s, [x, y]]) => `${s} : ${x} ici, ${y} là`).join(" ; ")}` : ""}`,
        },
        { cle: "temoins", libelle: "témoins communs (L)", valeur: String(temoins) },
        { cle: "manque", libelle: "ce qui manque", valeur: manque.join(", ") },
      ],
      lignes: [{ table: "plants", ligne: `${id} et ${autre}`, provenance: "D", temoin: null }],
    };
  });
}
