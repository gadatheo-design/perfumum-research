/**
 * Lot N2 : les rattachements d'une plante (table plante_rattachements,
 * posée par deploy/nettoyage/n2-rattachements.mjs).
 *
 * Une variété ou une matière première dit la fiche à laquelle elle est
 * rattachée (« Variété de X », « Matière tirée de X ») et l'espèce au bout
 * de la chaîne (une matière peut être tirée d'une variété), avec le nombre de
 * couples LOTUS de l'espèce : la page renvoie vers la composition de
 * l'espèce sans la recopier. Une espèce liste ses variétés et ses matières,
 * 200 au plus chacune, avec le total. Sans la table : rien.
 */
import { withMysqlConnection } from "./mysqlPool";
import { cleNaturelleSql } from "./ordreNaturel";
import { sqlInt } from "./sqlInt";

export const RATTACHEMENTS_MAX = 200;
const SOURCE_LOTUS = "LOTUS (Wikidata)";

export type TypeRattachement = "variete_de" | "matiere_de";
type Fiche = { id: number; name: string; latinName: string | null };
type Liste = { lignes: Fiche[]; total: number };

export type Rattachements = {
  parent: (Fiche & { type: TypeRattachement }) | null;
  espece: (Fiche & { couplesLotus: number }) | null;
  varietes: Liste;
  matieres: Liste;
};

const VIDE: Rattachements = { parent: null, espece: null, varietes: { lignes: [], total: 0 }, matieres: { lignes: [], total: 0 } };

type Ligne = Record<string, unknown>;

export async function rattachementsDeLaPlante(plantId: number): Promise<Rattachements> {
  try {
    return await withMysqlConnection(async conn => {
      const lire = async (sql: string, params: unknown[]) => ((await conn.query(sql, params)) as unknown as [Ligne[]])[0];
      const fiche = (l: Ligne): Fiche => ({ id: Number(l.id), name: String(l.name), latinName: (l.latin_name as string | null) ?? null });

      // Vers le haut : le parent direct, puis l'espèce au bout de la chaîne.
      let parent: Rattachements["parent"] = null;
      let espece: Rattachements["espece"] = null;
      const [haut] = await lire(
        `SELECT r.type, p.id, p.name, p.latin_name FROM plante_rattachements r JOIN plants p ON p.id = r.espece_id WHERE r.plant_id = ?`,
        [plantId]
      );
      if (haut) {
        parent = { ...fiche(haut), type: haut.type as TypeRattachement };
        let racine: Fiche = fiche(haut);
        const vus = new Set([plantId, racine.id]);
        for (let i = 0; i < 5; i++) {
          const [suivant] = await lire(
            `SELECT p.id, p.name, p.latin_name FROM plante_rattachements r JOIN plants p ON p.id = r.espece_id WHERE r.plant_id = ?`,
            [racine.id]
          );
          if (!suivant || vus.has(Number(suivant.id))) break;
          racine = fiche(suivant);
          vus.add(racine.id);
        }
        const [{ n }] = await lire("SELECT COUNT(*) AS n FROM plant_molecules WHERE plant_id = ? AND source = ?", [racine.id, SOURCE_LOTUS]);
        espece = { ...racine, couplesLotus: Number(n) };
      }

      // Vers le bas : variétés et matières rattachées à cette fiche.
      const limite = sqlInt(RATTACHEMENTS_MAX, { min: 1, max: RATTACHEMENTS_MAX });
      const enfants = async (type: TypeRattachement): Promise<Liste> => {
        const lignes = await lire(
          `SELECT p.id, p.name, p.latin_name FROM plante_rattachements r JOIN plants p ON p.id = r.plant_id
            WHERE r.espece_id = ? AND r.type = ? ORDER BY ${cleNaturelleSql("p.name")}, p.id LIMIT ${limite}`,
          [plantId, type]
        );
        const [{ n }] = await lire(
          "SELECT COUNT(*) AS n FROM plante_rattachements r JOIN plants p ON p.id = r.plant_id WHERE r.espece_id = ? AND r.type = ?",
          [plantId, type]
        );
        return { lignes: lignes.map(fiche), total: Number(n) };
      };
      return { parent, espece, varietes: await enfants("variete_de"), matieres: await enfants("matiere_de") };
    });
  } catch (erreur) {
    if ((erreur as { code?: string })?.code === "ER_NO_SUCH_TABLE") return VIDE;
    throw erreur;
  }
}
