/**
 * Lot S1 : proposer un axe de recherche à un énoncé d'après ses étiquettes.
 *
 * La correspondance étiquette → axe est une décision de Ted, écrite dans un tableur du dépôt
 * (FICHIER_ETIQUETTES) : une étiquette sans axe ne propose rien, et le fichier vide ne propose
 * rien du tout. Une proposition est un pont « contexte », « Candidate », à décider dans
 * /admin/sources/rapprochements ; une paire déjà proposée, reliée ou rejetée, ne l'est pas deux fois.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { PoolConnection } from "mysql2/promise";
import { insererProposition } from "./rapprochements";

export const FICHIER_ETIQUETTES = "deploy/sources/correspondance-etiquettes-axes.tsv";
export const METHODE_ETIQUETTE = "étiquette";
export const ETIQUETTES_CONNUES = ["Chimie", "Histoire", "Parfumerie", "Culture", "Botanique", "Tabac", "Encens", "Terroir", "Cannabis"] as const;
const ENTETE = ["etiquette", "axe_code", "remarque"];

/** Étiquette → code d'axe, ou null si Ted ne l'a rangée sous aucun axe. */
export type CorrespondanceEtiquettes = Map<string, string | null>;

export function lireCorrespondanceEtiquettes(texte: string): CorrespondanceEtiquettes {
  const lignes = texte
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter(l => l.trim() && !l.startsWith("#"));
  const entete = (lignes.shift() ?? "").split("\t").map(c => c.trim());
  if (ENTETE.some((c, i) => entete[i] !== c)) throw new Error(`Correspondance des étiquettes : en-tête attendu « ${ENTETE.join(" ⇥ ")} ».`);
  const correspondance: CorrespondanceEtiquettes = new Map();
  for (const ligne of lignes) {
    const [etiquette, code = ""] = ligne.split("\t").map(c => c.trim());
    if (!(ETIQUETTES_CONNUES as readonly string[]).includes(etiquette)) throw new Error(`Correspondance des étiquettes : étiquette inconnue « ${etiquette} ».`);
    if (correspondance.has(etiquette)) throw new Error(`Correspondance des étiquettes : « ${etiquette} » écrite deux fois.`);
    if (code && !/^AX\d{1,2}$/.test(code)) throw new Error(`Correspondance des étiquettes : code d'axe mal écrit pour « ${etiquette} » : « ${code} ».`);
    correspondance.set(etiquette, code || null);
  }
  return correspondance;
}

export type PropositionDAxe = { enonceId: number; axeCode: string; etiquettes: string[] };

/** Une proposition par énoncé et par axe ; deux étiquettes du même axe n'en font qu'une. */
export function propositionsDAxes(enonces: ReadonlyArray<{ id: number; etiquettes: readonly string[] }>, correspondance: CorrespondanceEtiquettes): PropositionDAxe[] {
  return enonces.flatMap(e => {
    const parAxe = new Map<string, string[]>();
    for (const etiquette of e.etiquettes) {
      const code = correspondance.get(etiquette);
      if (code) parAxe.set(code, [...(parAxe.get(code) ?? []), etiquette]);
    }
    return [...parAxe].map(([axeCode, etiquettes]) => ({ enonceId: e.id, axeCode, etiquettes }));
  });
}

function lireLeFichier(): string {
  const fichier = path.resolve(process.cwd(), FICHIER_ETIQUETTES);
  if (!existsSync(fichier)) throw new Error(`Fichier introuvable : ${FICHIER_ETIQUETTES}.`);
  return readFileSync(fichier, "utf8");
}

export type RapportDesAxes = { enonces: number; nouvelles: number; dejaProposees: number; parAxe: Record<string, number>; etiquettesSansAxe: string[] };

/** Écrit les propositions nouvelles, « Candidate ». Ne touche à aucun énoncé. */
export async function proposerAxesParEtiquettes(conn: PoolConnection, texte: string = lireLeFichier()): Promise<RapportDesAxes> {
  const correspondance = lireCorrespondanceEtiquettes(texte);
  const [axes] = await conn.query("SELECT id, code, name FROM research_axes");
  const parCode = new Map((axes as Array<{ id: number; code: string; name: string }>).map(a => [String(a.code), a]));
  const absents = [...new Set([...correspondance.values()].filter((c): c is string => c !== null && !parCode.has(c)))];
  if (absents.length) throw new Error(`Correspondance des étiquettes : aucun axe de recherche ne porte le code ${absents.join(", ")}.`);

  const [rows] = await conn.query("SELECT id, etiquettes FROM enonces WHERE statut <> 'Rejetée' AND etiquettes IS NOT NULL ORDER BY id");
  const enonces = (rows as Array<{ id: number; etiquettes: unknown }>).map(e => {
    const v = typeof e.etiquettes === "string" ? JSON.parse(e.etiquettes) : e.etiquettes;
    return { id: Number(e.id), etiquettes: Array.isArray(v) ? v.map(String) : [] };
  });
  const rapport: RapportDesAxes = {
    enonces: enonces.length,
    nouvelles: 0,
    dejaProposees: 0,
    parAxe: {},
    etiquettesSansAxe: ETIQUETTES_CONNUES.filter(e => !correspondance.get(e)),
  };
  for (const p of propositionsDAxes(enonces, correspondance)) {
    const axe = parCode.get(p.axeCode)!;
    const nouvelle = await insererProposition(conn, {
      enonceId: p.enonceId,
      champ: "contexte",
      cible: { type: "Axe", table: "research_axes", id: Number(axe.id), libelle: `${axe.code} · ${axe.name}` },
      methode: METHODE_ETIQUETTE,
      indice: `étiquette${p.etiquettes.length > 1 ? "s" : ""} : ${p.etiquettes.join(", ")}`,
    });
    if (nouvelle) {
      rapport.nouvelles++;
      rapport.parAxe[p.axeCode] = (rapport.parAxe[p.axeCode] ?? 0) + 1;
    } else rapport.dejaProposees++;
  }
  return rapport;
}
