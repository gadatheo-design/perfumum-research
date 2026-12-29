/**
 * Lot X1 : les fiches plante peut-être équivalentes à une autre (D). Lecture seule, jamais enregistré :
 * une proposition de lecture, ni fusion ni redirection.
 */
import type { PoolConnection } from "mysql2/promise";
import { listeDeTextes, nomLatinSansAuteur } from "../../shared/nomsLatins";
import type { MarqueBrute } from "../../shared/dessin/assembler";
import { adresseDUnObjet } from "../../shared/objets";
import { comparerNaturel } from "../../shared/ordreNaturel";
import { lireProvenance } from "../../shared/provenance";
import { ouRien } from "./enoncesPublics";
import { COLLATION_NATURELLE, motifCommencePar, motifContient } from "./ordreNaturel";

type Ligne = Record<string, any>;
const lire = async (conn: PoolConnection, sql: string, params: unknown[] = []) => (await conn.query(sql, params))[0] as Ligne[];
const texte = (v: unknown) => String(v ?? "").trim();

interface LigneDeCouple {
  plante: number;
  molecule: number;
  source: string;
  notice: number | null;
}

/** Les couples de ces plantes, dans les deux tables ; un visiteur n'a ni ligne P ou N, ni notice hors de vue. */
async function couplesDesPlantes(conn: PoolConnection, plantes: number[], noticesHors: ReadonlySet<number>, admin: boolean): Promise<LigneDeCouple[]> {
  if (!plantes.length) return [];
  const composition = (await lire(conn, "SELECT plant_id, molecule_id, source, provenance FROM plant_molecules WHERE plant_id IN (?)", [plantes])).filter(r => admin || !["P", "N"].includes(lireProvenance(r.provenance)));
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
export async function fichesEquivalentes(conn: PoolConnection, centre: Ligne, o: { admin: boolean; plantesHors: ReadonlySet<number>; fichesHors: ReadonlySet<number> }): Promise<MarqueBrute[]> {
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

  const couples = await couplesDesPlantes(conn, [id, ...candidates.keys()], o.fichesHors, o.admin);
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
