/**
 * Lot X1 : exploration.chercher. Une graphie est cherchée telle quelle, dans toute écriture : ni
 * découpage, ni dictionnaire, ni traduction. La casse et les accents ne sont mis de côté que pour
 * l'écriture latine. Chaque résultat dit la colonne où la chaîne se lit, et la graphie telle que stockée.
 * Lecture seule ; les fiches masquées et les énoncés non publics n'y entrent pas pour un visiteur.
 *
 * « synonyms » et « pubchem_synonyms » sont des listes JSON sans index : leur lecture balaie la table
 * (mesure dans docs/RAPPORT-LOT-X1.md).
 */
import type { PoolConnection } from "mysql2/promise";
import { chercherDansLeJeuPrive } from "../_core/jeuLocalPrive";
import { detecterEcriture, listeDeTextes, porteLaGraphie, type Ecriture, type FormePrivee } from "../../shared/formes";
import { adresseDUnObjet } from "../../shared/objets";
import { enoncesQuiPortent, ouRien } from "./enoncesPublics";
import { withMysqlConnection } from "./mysqlPool";
import { COLLATION_NATURELLE, cleNaturelleSql, motifContient } from "./ordreNaturel";

export const RESULTATS_PAR_GROUPE = 20;
const GRAPHIES_PAR_RESULTAT = 3;
const EXTRAIT = 80;

export interface ResultatDeGraphie {
  type: string;
  id: number | string;
  nom: string;
  adresse: string | null;
  /** plants.nature, pour une plante. */
  nature?: string | null;
  /** Où la chaîne se lit, et comment elle y est écrite. */
  trouvees: Array<{ colonne: string; graphie: string }>;
}
export interface GroupeDeResultats {
  type: string;
  total: number;
  resultats: ResultatDeGraphie[];
}
export interface GraphieCherchee {
  graphie: string;
  ecriture: Ecriture;
  total: number;
  groupes: GroupeDeResultats[];
  /** Site d'essai seulement ; à part, jamais dans les totaux. */
  essaiPrive?: { total: number; formes: FormePrivee[] };
}

interface Colonne {
  nom: string;
  libelle: string;
  json?: true;
}
const TABLES: ReadonlyArray<{ type: string; table: string; colonnes: Colonne[]; nature?: true }> = [
  { type: "plante", table: "plants", nature: true, colonnes: [{ nom: "name", libelle: "nom" }, { nom: "latin_name", libelle: "nom latin" }, { nom: "synonyms", libelle: "synonyme (import botanique)", json: true }] },
  { type: "matière", table: "raw_materials", colonnes: [{ nom: "name", libelle: "nom" }] },
  { type: "molécule", table: "molecules", colonnes: [{ nom: "name", libelle: "nom" }, { nom: "name_en", libelle: "nom anglais" }, { nom: "pubchem_synonyms", libelle: "synonyme (PubChem)", json: true }] },
];

/** Le passage autour de la chaîne, sans rien réécrire. */
function extrait(texte: string, q: string): string {
  const latine = detecterEcriture(q) === "latine";
  const i = (latine ? texte.toLowerCase() : texte).indexOf(latine ? q.toLowerCase() : q);
  const debut = Math.max(0, i - EXTRAIT);
  const fin = Math.min(texte.length, Math.max(i, 0) + q.length + EXTRAIT);
  return `${debut ? "…" : ""}${texte.slice(debut, fin).trim()}${fin < texte.length ? "…" : ""}`;
}

export async function chercherUneGraphie(q: string, regard: { admin: boolean; plantesMasquees: Set<number> }): Promise<GraphieCherchee> {
  return withMysqlConnection(conn => chercherAvec(conn, q, regard));
}

/** La requête d'une table : ce que l'on mesure (EXPLAIN) est ce que l'on exécute. */
export function requeteDeLaTable(type: string, q: string, hors: number[]) {
  const t = TABLES.find(x => x.type === type)!;
  const collation = detecterEcriture(q) === "latine" ? COLLATION_NATURELLE : "utf8mb4_bin";
  const contient = (c: Colonne) => `${c.json ? `CAST(${c.nom} AS CHAR)` : c.nom} COLLATE ${collation} LIKE ?`;
  // Une liste JSON écrit ses guillemets et ses barres échappés : la chaîne cherchée aussi.
  const motifs = t.colonnes.map(c => motifContient(c.json ? JSON.stringify(q).slice(1, -1) : q));
  const ou = `(${t.colonnes.map(contient).join(" OR ")})${hors.length ? " AND id NOT IN (?)" : ""}`;
  return {
    t,
    compte: { sql: `SELECT COUNT(*) AS n FROM ${t.table} WHERE ${ou}`, params: [...motifs, ...(hors.length ? [hors] : [])] as unknown[] },
    page: {
      sql: `SELECT id, ${t.nature ? "nature, " : ""}${t.colonnes.map(c => c.nom).join(", ")}, ${t.colonnes.map((c, i) => `${contient(c)} AS trouve${i}`).join(", ")}
         FROM ${t.table} WHERE ${ou}
        ORDER BY (name COLLATE ${collation} = ?) DESC, ${cleNaturelleSql("name")}, id LIMIT ${RESULTATS_PAR_GROUPE}`,
      params: [...motifs, ...motifs, ...(hors.length ? [hors] : []), q] as unknown[],
    },
  };
}

async function chercherAvec(conn: PoolConnection, q: string, regard: { admin: boolean; plantesMasquees: Set<number> }): Promise<GraphieCherchee> {
  const lire = async (sql: string, params: unknown[]) => (await conn.query(sql, params))[0] as Array<Record<string, any>>;
  const ecriture = detecterEcriture(q);
  const collation = ecriture === "latine" ? COLLATION_NATURELLE : "utf8mb4_bin";
  const groupes: GroupeDeResultats[] = [];
  for (const { type } of TABLES) {
    const { t, compte, page } = requeteDeLaTable(type, q, type === "plante" && !regard.admin ? [...regard.plantesMasquees] : []);
    const total = Number((await lire(compte.sql, compte.params))[0]?.n ?? 0);
    const lues = total ? await lire(page.sql, page.params) : [];
    groupes.push({
      type,
      total,
      resultats: lues.map(r => ({
        type,
        id: Number(r.id),
        nom: String(r.name ?? ""),
        adresse: adresseDUnObjet(type, Number(r.id)),
        ...(t.nature ? { nature: r.nature ? String(r.nature) : null } : {}),
        trouvees: t.colonnes
          .flatMap((c, i) => {
            if (!Number(r[`trouve${i}`])) return [];
            const valeurs = c.json ? listeDeTextes(r[c.nom]) : [String(r[c.nom])];
            const portees = valeurs.filter(v => porteLaGraphie(v, q));
            return (portees.length ? portees : valeurs.slice(0, 1)).map(graphie => ({ colonne: c.libelle, graphie }));
          })
          .slice(0, GRAPHIES_PAR_RESULTAT),
      })),
    });
  }

  const enonces = await ouRien(() => enoncesQuiPortent(conn, motifContient(q), collation), []);
  const lesEnonces = enonces.map((e): ResultatDeGraphie => ({
    type: "énoncé",
    id: e.id,
    nom: e.cle,
    adresse: adresseDUnObjet("énoncé", e.id),
    trouvees: ([["sujet écrit", e.sujet], ["objet écrit", e.objet], ["affirmation", e.affirmation]] as const).filter(([, t]) => porteLaGraphie(t, q)).map(([colonne, t]) => ({ colonne, graphie: extrait(t, q) })),
  }));
  // Un lien des notes, retiré du texte rendu, ne fait pas un résultat.
  const portes = lesEnonces.filter(e => e.trouvees.length);
  groupes.push({ type: "énoncé", total: portes.length, resultats: portes.slice(0, RESULTATS_PAR_GROUPE) });

  const motif = motifContient(q);
  const descripteurs = await lire(
    `SELECT nom, source FROM (
        SELECT DISTINCT name AS nom, 'catalogue des descripteurs' AS source FROM odor_descriptors WHERE name COLLATE ${collation} LIKE ?
        UNION SELECT DISTINCT descriptor, 'Pyrfume' FROM pyrfume_olfactory_descriptors WHERE descriptor COLLATE ${collation} LIKE ?
      ) d ORDER BY ${cleNaturelleSql("nom")}, source`,
    [motif, motif]
  );
  groupes.push({
    type: "descripteur",
    total: descripteurs.length,
    resultats: descripteurs.slice(0, RESULTATS_PAR_GROUPE).map(d => ({ type: "descripteur", id: `${d.nom} (${d.source})`, nom: String(d.nom), adresse: null, trouvees: [{ colonne: String(d.source), graphie: String(d.nom) }] })),
  });

  const privees = chercherDansLeJeuPrive(q);
  return {
    graphie: q,
    ecriture,
    total: groupes.reduce((n, g) => n + g.total, 0),
    groupes,
    ...(privees.length ? { essaiPrive: { total: privees.length, formes: privees.slice(0, RESULTATS_PAR_GROUPE) } } : {}),
  };
}
