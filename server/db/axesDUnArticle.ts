/**
 * Lot X1 : les axes d'un article, chacun par sa voie. Lecture seule ; la page de l'article et l'explorateur
 * lisent ici, pour ne pas nommer deux fois autrement le même lien.
 *
 * `bibliography_axis_links.axis_id` désigne `research_axes` (schéma, inventaire du lot L). Un identifiant
 * qui n'existe que parmi les thèmes (`thematic_axes`) est rendu comme un thème : rien ne disparaît.
 */
import type { PoolConnection } from "mysql2/promise";
import { listeDeTextes } from "../../shared/nomsLatins";
import type { Voie } from "../../shared/dessin/spec";
import { lireAxesEtThemes } from "./enoncesPublics";

type Ligne = Record<string, any>;
const lire = async (conn: PoolConnection, sql: string, params: unknown[] = []) => (await conn.query(sql, params))[0] as Ligne[];
const texte = (v: unknown) => String(v ?? "").trim();

interface LigneLue {
  table: "bibliography_axis_links" | "v3_references";
  ligne: string;
}
export interface AxeDUnArticle {
  id: number;
  code: string;
  nom: string;
  /** La plus directe ; les chemins sont tous dits. */
  voie: Voie;
  chemins: string[];
  lignes: LigneLue[];
}
export type ThemeDUnArticle = Omit<AxeDUnArticle, "chemins"> & { reference: string | null };

/** La fin d'un DOI, sans adresse ni casse : deux tables l'écrivent chacune à sa façon. */
const doiNu = (v: unknown) => texte(v).toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, "").replace(/^doi:\s*/, "");

/**
 * Ses liens directs, puis les thèmes de sa référence au même DOI (`v3_references`) et l'axe de chacun
 * (`theme_axe`). Un axe compte une fois. `directs` : sans la référence au même DOI.
 */
export async function axesDUnArticle(conn: PoolConnection, id: number, o: { directs?: boolean } = {}): Promise<{ axes: AxeDUnArticle[]; themes: ThemeDUnArticle[] }> {
  const connus = await lireAxesEtThemes(conn);
  const axes = new Map<number, AxeDUnArticle>();
  const themes = new Map<number, ThemeDUnArticle>();
  const unAxe = (axeId: number, voie: Voie, chemin: string, ligne: LigneLue) => {
    const a = connus.axes.get(axeId)!;
    const m = axes.get(axeId) ?? axes.set(axeId, { id: a.id, code: a.code, nom: a.nom, voie, chemins: [], lignes: [] }).get(axeId)!;
    if (!m.chemins.includes(chemin)) m.chemins.push(chemin);
    if (!m.lignes.some(l => l.table === ligne.table && l.ligne === ligne.ligne)) m.lignes.push(ligne);
  };
  const unTheme = (themeId: number, voie: Voie, reference: string | null, ligne: LigneLue) => {
    const t = connus.themes.get(themeId)!;
    (themes.get(themeId) ?? themes.set(themeId, { id: t.id, code: t.code, nom: t.nom, voie, reference, lignes: [] }).get(themeId)!).lignes.push(ligne);
    if (t.axeId !== null) unAxe(t.axeId, "thème", `par le thème ${t.code} « ${t.nom} »`, ligne);
  };

  const liens = await lire(conn, "SELECT id, axis_id FROM bibliography_axis_links WHERE bibliography_id = ? ORDER BY id", [id]);
  const ligneDuLien = (l: Ligne): LigneLue => ({ table: "bibliography_axis_links", ligne: String(l.id) });
  // Les axes d'abord : une voie directe l'emporte sur celle d'un thème.
  for (const l of liens) if (connus.axes.has(Number(l.axis_id))) unAxe(Number(l.axis_id), "direct", "lien direct", ligneDuLien(l));
  for (const l of liens) if (!connus.axes.has(Number(l.axis_id)) && connus.themes.has(Number(l.axis_id))) unTheme(Number(l.axis_id), "direct", null, ligneDuLien(l));
  if (o.directs) return { axes: [...axes.values()], themes: [...themes.values()] };

  const [fiche] = await lire(conn, "SELECT doi FROM bibliography_entries WHERE id = ?", [id]);
  const doi = doiNu(fiche?.doi);
  if (doi) {
    const lues = await lire(conn, "SELECT id, entry_key, doi, axis_primary_id, axis_primary_code, axes_secondary FROM v3_references WHERE LOWER(doi) LIKE ? ORDER BY id", [`%${doi.replace(/[\\%_]/g, c => `\\${c}`)}`]);
    for (const r of lues.filter(x => doiNu(x.doi) === doi)) {
      const codes = new Set([texte(r.axis_primary_code), ...listeDeTextes(r.axes_secondary)].filter(Boolean));
      for (const t of connus.themes.values())
        if (t.id === Number(r.axis_primary_id) || codes.has(t.code)) unTheme(t.id, "thème", texte(r.entry_key) || null, { table: "v3_references", ligne: String(r.id) });
    }
  }
  return { axes: [...axes.values()], themes: [...themes.values()] };
}
