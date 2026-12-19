/**
 * Les deux grands réseaux plantes–molécules : une vue bornée (finitions L3, 15.12).
 *
 * /graphe-plante-molecule et /reseau-plantes-molecules chargeaient tous les couples de
 * plant_molecules, page après page : après l'application de LOTUS, environ 79 000 couples,
 * soit environ 20 Mo. Un graphe de forces ne montre d'ailleurs rien de lisible au-delà de
 * quelques milliers de liens.
 *
 * La vue : les plantes les plus reliées d'abord (nombre de couples, puis identifiant), `limit`
 * plantes (RESEAU_PLANTES_DEFAUT, RESEAU_PLANTES_MAX au plus : la page ajoute « Charger
 * plus »), et pour chacune ses COUPLES_PAR_PLANTE couples les plus parlants : signature d'abord,
 * puis rôle (majeur, secondaire, variable, trace, non renseigné), puis pourcentage typique
 * décroissant, puis identifiant de la molécule. Chaque plante de la vue dit son nombre total de
 * couples. Au plus 100 × 40 = 4 000 couples.
 *
 * Le résumé est calculé par le serveur sur tous les couples qui passent les filtres : comptes,
 * dix premières plantes et molécules, familles. Les filtres : famille botanique, famille de
 * molécules.
 */
import { withMysqlConnection } from "./mysqlPool";
import { etHorsPlantesMasqueesTexte } from "./plantesMasquees";
import { sqlInt } from "./sqlInt";
import { cleNaturelleSql } from "./ordreNaturel";

export const RESEAU_PLANTES_DEFAUT = 25;
export const RESEAU_PLANTES_MAX = 100;
export const COUPLES_PAR_PLANTE = 40;
/** Familles proposées aux filtres, au plus. */
const FAMILLES_MAX = 300;

export type FiltresReseau = { familleBotanique?: string | null; familleMoleculaire?: string | null };

export type CoupleDuReseau = {
  plantId: number;
  moleculeId: number;
  plantName: string;
  plantLatinName: string | null;
  plantFamily: string | null;
  moleculeName: string;
  moleculeFamily: string | null;
  percentageMin: string | null;
  percentageMax: string | null;
  percentageTypical: string | null;
  isSignature: number | null;
  role: string | null;
};

export type ReseauPlantesMolecules = {
  vue: {
    links: CoupleDuReseau[];
    plantes: Array<{ plantId: number; nom: string; couples: number; montres: number }>;
    couplesMontres: number;
    plantesRestantes: number;
    couplesParPlante: number;
  };
  resume: {
    totalCouples: number;
    plantes: number;
    molecules: number;
    signatures: number;
    majeurs: number;
    secondaires: number;
    traces: number;
    topPlantes: Array<{ plantId: number; nom: string; couples: number; signatures: number }>;
    topMolecules: Array<{ moleculeId: number; nom: string; famille: string | null; plantes: number }>;
    famillesBotaniques: Array<{ famille: string; plantes: number; couples: number }>;
    famillesMoleculaires: Array<{ famille: string; molecules: number; couples: number }>;
  };
  filtres: { famillesBotaniques: string[]; famillesMoleculaires: string[] };
};

type Ligne = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);
const t = (v: unknown) => (v === null || v === undefined ? null : String(v));

function clauses(f: FiltresReseau, horsMasquees = ""): { where: string; params: string[] } {
  const parts: string[] = horsMasquees ? [horsMasquees] : [];
  const params: string[] = [];
  if (f.familleBotanique) {
    parts.push("p.family = ?");
    params.push(f.familleBotanique);
  }
  if (f.familleMoleculaire) {
    parts.push("m.family = ?");
    params.push(f.familleMoleculaire);
  }
  return { where: parts.length ? `WHERE ${parts.join(" AND ")}` : "", params };
}

const JOINTURES = "FROM plant_molecules pm JOIN plants p ON p.id = pm.plant_id JOIN molecules m ON m.id = pm.molecule_id";
const ORDRE_DES_COUPLES =
  "pm.is_signature DESC, FIELD(pm.role, 'majeur', 'secondaire', 'variable', 'trace') = 0, FIELD(pm.role, 'majeur', 'secondaire', 'variable', 'trace'), pm.percentage_typical IS NULL, pm.percentage_typical DESC, pm.molecule_id";

/** `masquer` : sans les couples des plantes masquées (lot N3d, C10), ni dans la vue ni dans le résumé. */
export async function reseauPlantesMolecules(options: FiltresReseau & { limit?: number; masquer?: boolean }): Promise<ReseauPlantesMolecules> {
  const limit = sqlInt(options.limit ?? RESEAU_PLANTES_DEFAUT, { min: 1, max: RESEAU_PLANTES_MAX });
  const parPlante = sqlInt(COUPLES_PAR_PLANTE, { min: 1, max: COUPLES_PAR_PLANTE });
  const horsMasquees = options.masquer ? (await etHorsPlantesMasqueesTexte("pm.plant_id")).replace(/^ AND /, "") : "";
  const { where, params } = clauses(options, horsMasquees);
  return withMysqlConnection(async conn => {
    const lire = async (requete: string, p: unknown[] = params) => {
      const [rows] = await conn.query(requete, p);
      return rows as Ligne[];
    };

    // Les plantes les plus reliées (dans les filtres) : la vue en prend `limit`.
    const classement = await lire(
      `SELECT pm.plant_id, MAX(p.name) AS nom, COUNT(*) AS couples, SUM(pm.is_signature = 1) AS signatures
       ${JOINTURES} ${where} GROUP BY pm.plant_id ORDER BY couples DESC, pm.plant_id LIMIT ${sqlInt(Math.max(limit, 10), { min: 1, max: RESEAU_PLANTES_MAX })}`
    );
    const retenues = classement.slice(0, limit);
    const ids = retenues.map(r => n(r.plant_id));

    let links: CoupleDuReseau[] = [];
    if (ids.length) {
      const rows = await lire(
        `SELECT * FROM (
           SELECT pm.plant_id, pm.molecule_id, p.name AS plant_name, p.latin_name, p.family AS plant_family, m.name AS molecule_name,
                  m.family AS molecule_family, pm.percentage_min, pm.percentage_max, pm.percentage_typical, pm.is_signature, pm.role,
                  ROW_NUMBER() OVER (PARTITION BY pm.plant_id ORDER BY ${ORDRE_DES_COUPLES}) AS rang
           ${JOINTURES} ${where ? `${where} AND` : "WHERE"} pm.plant_id IN (${ids.map(() => "?").join(", ")})
         ) x WHERE x.rang <= ${parPlante}`,
        [...params, ...ids]
      );
      const ordre = new Map(ids.map((id, i) => [id, i]));
      links = rows
        .sort((a, b) => (ordre.get(n(a.plant_id)) ?? 0) - (ordre.get(n(b.plant_id)) ?? 0) || n(a.rang) - n(b.rang))
        .map(r => ({
          plantId: n(r.plant_id),
          moleculeId: n(r.molecule_id),
          plantName: String(r.plant_name ?? ""),
          plantLatinName: t(r.latin_name),
          plantFamily: t(r.plant_family),
          moleculeName: String(r.molecule_name ?? ""),
          moleculeFamily: t(r.molecule_family),
          percentageMin: t(r.percentage_min),
          percentageMax: t(r.percentage_max),
          percentageTypical: t(r.percentage_typical),
          isSignature: r.is_signature === null || r.is_signature === undefined ? null : n(r.is_signature),
          role: t(r.role),
        }));
    }
    const montres = new Map<number, number>();
    for (const l of links) montres.set(l.plantId, (montres.get(l.plantId) ?? 0) + 1);

    const [totaux] = await lire(
      `SELECT COUNT(*) AS couples, COUNT(DISTINCT pm.plant_id) AS plantes, COUNT(DISTINCT pm.molecule_id) AS molecules,
              COALESCE(SUM(pm.is_signature = 1), 0) AS signatures, COALESCE(SUM(pm.role = 'majeur'), 0) AS majeurs,
              COALESCE(SUM(pm.role = 'secondaire'), 0) AS secondaires, COALESCE(SUM(pm.role = 'trace'), 0) AS traces
       ${JOINTURES} ${where}`
    );
    const topMolecules = await lire(
      `SELECT pm.molecule_id, MAX(m.name) AS nom, MAX(m.family) AS famille, COUNT(*) AS plantes
       ${JOINTURES} ${where} GROUP BY pm.molecule_id ORDER BY plantes DESC, pm.molecule_id LIMIT 10`
    );
    const famillesBotaniques = await lire(
      `SELECT COALESCE(p.family, '') AS famille, COUNT(DISTINCT pm.plant_id) AS plantes, COUNT(*) AS couples
       ${JOINTURES} ${where} GROUP BY COALESCE(p.family, '') ORDER BY plantes DESC, couples DESC, famille LIMIT ${FAMILLES_MAX}`
    );
    const famillesMoleculaires = await lire(
      `SELECT COALESCE(m.family, '') AS famille, COUNT(DISTINCT pm.molecule_id) AS molecules, COUNT(*) AS couples
       ${JOINTURES} ${where} GROUP BY COALESCE(m.family, '') ORDER BY molecules DESC, couples DESC, famille LIMIT ${FAMILLES_MAX}`
    );
    // Les familles proposées aux filtres : toutes, sans les filtres, dans l'ordre naturel.
    const options_ = async (colonne: "p.family" | "m.family") =>
      (
        await lire(
          `SELECT ${colonne} AS famille ${JOINTURES} WHERE ${colonne} IS NOT NULL AND ${colonne} <> ''
           GROUP BY ${colonne} ORDER BY ${cleNaturelleSql(colonne)}, ${colonne} LIMIT ${FAMILLES_MAX}`,
          []
        )
      ).map(r => String(r.famille));

    const nPlantes = n(totaux?.plantes);
    return {
      vue: {
        links,
        plantes: retenues.map(r => ({ plantId: n(r.plant_id), nom: String(r.nom ?? ""), couples: n(r.couples), montres: montres.get(n(r.plant_id)) ?? 0 })),
        couplesMontres: links.length,
        plantesRestantes: Math.max(0, nPlantes - retenues.length),
        couplesParPlante: parPlante,
      },
      resume: {
        totalCouples: n(totaux?.couples),
        plantes: nPlantes,
        molecules: n(totaux?.molecules),
        signatures: n(totaux?.signatures),
        majeurs: n(totaux?.majeurs),
        secondaires: n(totaux?.secondaires),
        traces: n(totaux?.traces),
        topPlantes: classement.slice(0, 10).map(r => ({ plantId: n(r.plant_id), nom: String(r.nom ?? ""), couples: n(r.couples), signatures: n(r.signatures) })),
        topMolecules: topMolecules.map(r => ({ moleculeId: n(r.molecule_id), nom: String(r.nom ?? ""), famille: t(r.famille), plantes: n(r.plantes) })),
        famillesBotaniques: famillesBotaniques.map(r => ({ famille: String(r.famille), plantes: n(r.plantes), couples: n(r.couples) })),
        famillesMoleculaires: famillesMoleculaires.map(r => ({ famille: String(r.famille), molecules: n(r.molecules), couples: n(r.couples) })),
      },
      filtres: { famillesBotaniques: await options_("p.family"), famillesMoleculaires: await options_("m.family") },
    };
  });
}
