/**
 * Lot X1 : d'où vient chaque ligne montrée par l'explorateur ou comptée par une comparaison, et la phrase
 * de lecture d'une marque (shared/phrases.ts). Lecture seule ; les lignes reçues ont déjà passé les
 * règles de visibilité, et seules des colonnes publiques sont lues.
 */
import type { PoolConnection } from "mysql2/promise";
import type { SourceDeLigne, SpecRelations } from "../../shared/dessin/spec";
import type { Provenance } from "../../shared/provenance";
import { RANG_DE_PROVENANCE } from "../../shared/provenance";
import { phraseDeLecture, verbeDeLaCategorie } from "../../shared/phrases";
import { estDansLaFumee } from "../../shared/roleDuCouple";

export interface LigneASourcer {
  table: string;
  ligne: string;
  provenance: Provenance;
  temoin: number | null;
}

const PAR_LOT = 2000;
export const SOURCES_PAR_MARQUE = 5;
const cleDeLigne = (l: Pick<LigneASourcer, "table" | "ligne">) => `${l.table} ${l.ligne}`;
const nombre = (v: unknown) => String(Math.round(Number(v) * 100) / 100).replace(".", ",");
const rang = (s: Provenance) => RANG_DE_PROVENANCE.indexOf(s);

/** La source d'une ligne ; `titres` : les notices connues. */
export type LireLaSource = (l: LigneASourcer) => SourceDeLigne;

export async function sourcesDesLignes(conn: PoolConnection, lues: LigneASourcer[], titres: ReadonlyMap<number, { titre: string }>): Promise<LireLaSource> {
  const lire = async (sql: string, cles: unknown[]) => {
    const r: Array<Record<string, any>> = [];
    for (let i = 0; i < cles.length; i += PAR_LOT) r.push(...((await conn.query(sql, [cles.slice(i, i + PAR_LOT)]))[0] as Array<Record<string, any>>));
    return r;
  };
  const de = (table: string) => [...new Set(lues.filter(l => l.table === table).map(l => l.ligne))];
  const connues = new Map<string, { source: string; precision: string | null }>();

  const couples = de("plant_molecules").map(c => c.split("-").map(Number));
  for (const r of await lire("SELECT plant_id, molecule_id, source, role, percentage_typical, percentage FROM plant_molecules WHERE (plant_id, molecule_id) IN (?)", couples)) {
    const part = r.percentage_typical ?? r.percentage;
    connues.set(`plant_molecules ${r.plant_id}-${r.molecule_id}`, {
      source: String(r.source ?? "").trim() || "une ligne de composition sans source écrite",
      // Une source sur la pyrolyse dit ce que porte la fumée (lot N3d) : la phrase ne le laisse pas croire de la plante.
      precision: [part === null || part === undefined ? null : `${nombre(part)} %`, estDansLaFumee(r.role) ? "relevé dans sa fumée, pas dans la plante" : null].filter(Boolean).join(", ") || null,
    });
  }
  for (const r of await lire("SELECT id, source, statut FROM litterature_liens WHERE id IN (?)", de("litterature_liens").filter(l => /^\d+$/.test(l)).map(Number)))
    connues.set(`litterature_liens ${r.id}`, { source: `${String(r.source ?? "").trim() || "littérature"}, lien ${r.statut}`, precision: null });

  return l => {
    const base = { table: l.table, sigle: l.provenance };
    const connue = connues.get(cleDeLigne(l));
    if (connue) {
      const titre = l.temoin !== null ? titres.get(l.temoin)?.titre : undefined;
      const notice = l.temoin !== null && l.table === "litterature_liens" ? `notice ${l.temoin}${titre ? ` « ${couper(titre)} »` : ""}` : null;
      return { ...base, source: connue.source, texte: [connue.source, connue.precision, notice].filter(Boolean).join(", ") };
    }
    const source =
      l.table === "rapprochements_proposes" ? (l.provenance === "P" ? "un pont proposé" : "un pont accepté")
      : l.table === "bibliography_entity_links" ? "un lien de la bibliographie du site"
      : l.table === "enonce_entree_liens" || l.table === "enonce_document_liens" ? "un appui noté sur l'énoncé"
      : `la table ${l.table}`;
    return { ...base, source, texte: `${source}, ligne ${l.ligne}` };
  };
}
const couper = (t: string) => ([...t].length <= 60 ? t : `${[...t].slice(0, 59).join("").trimEnd()}…`);

/** Les sources distinctes de ces lignes, les plus fortes d'abord. */
export function sourcesDistinctes(lignes: LigneASourcer[], lire: LireLaSource): SourceDeLigne[] {
  const vues = new Map<string, SourceDeLigne>();
  for (const l of lignes) {
    const s = lire(l);
    const cle = `${s.sigle} ${s.texte}`;
    if (!vues.has(cle)) vues.set(cle, s);
  }
  return [...vues.values()].sort((a, b) => rang(a.sigle) - rang(b.sigle));
}

/** Le nom d'un objet dans une phrase. */
export const nomDansLaPhrase = (type: string, nom: string): string => (type === "article" ? `« ${couper(nom)} »` : type === "énoncé" ? `énoncé ${nom}` : nom);

/** Donne à chaque marque ses sources et sa phrase de lecture. `objets` : l'objet de la phrase, quand c'est un couple. */
export async function phraser(conn: PoolConnection, spec: SpecRelations, titres: ReadonlyMap<number, { titre: string }>, objets: ReadonlyMap<string, string>): Promise<void> {
  const lire = await sourcesDesLignes(conn, spec.lignes, titres);
  const parMarque = new Map<string, LigneASourcer[]>();
  for (const l of spec.lignes) {
    const cle = `${l.groupe}\n${l.marque}`;
    (parMarque.get(cle) ?? parMarque.set(cle, []).get(cle)!).push(l);
  }
  const plantes = [...new Set(spec.groupes.flatMap(g => g.marques).filter(m => m.type === "plante").map(m => Number(m.id)))];
  const natures = new Map<number, string | null>();
  if (plantes.length) for (const r of (await conn.query("SELECT id, nature FROM plants WHERE id IN (?)", [plantes]))[0] as Array<Record<string, any>>) natures.set(Number(r.id), r.nature ? String(r.nature) : null);
  const centre = nomDansLaPhrase(spec.centre.type, spec.centre.nom);
  for (const g of spec.groupes)
    for (const m of g.marques) {
      if (m.type === "plante") m.nature = natures.get(Number(m.id)) ?? null;
      const sources = sourcesDistinctes(parMarque.get(`${g.cle}\n${m.cle}`) ?? [], lire);
      const verbe = verbeDeLaCategorie(g.cle);
      const lie = nomDansLaPhrase(m.type, m.nom);
      const objet = objets.get(`${g.cle}\n${m.type}:${m.id}`) ?? centre;
      const phrase = phraseDeLecture({
        sujet: verbe?.inverse ? lie : centre,
        relation: verbe?.relation ?? g.libelle.toLowerCase(),
        objet: verbe?.inverse ? objet : lie,
        ...(g.calculee ? { regle: g.regle } : { sources }),
      });
      if (phrase) m.phrase = phrase;
      if (!g.calculee) m.sources = sources.slice(0, SOURCES_PAR_MARQUE);
    }
}
