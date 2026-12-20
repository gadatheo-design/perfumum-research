/**
 * Lot N4b, 2.1 : chaque écriture d'un lien nomme sa provenance (V formulaire d'administration,
 * L LOTUS, N notes de Ted, P proposition, B import sans preuve, H hérité ; un script de nettoyage
 * garde celle de la ligne d'origine). Sans base : lecture du code.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { PROVENANCE_DE_L_ECRITURE, provenanceDuFormulaire } from "../shared/provenance";
import {
  DRIZZLE_A_PROVENANCE,
  ECRITURES_DE_PROVENANCE,
  EXPRESSIONS_DU_SIGLE,
  TABLES_A_PROVENANCE,
} from "./test-support/provenance-ecritures";

const RACINE = join(__dirname, "..");
const DOSSIERS = ["server", "shared", "deploy", "tools"];
const HORS = [/\.test\.ts$/, /\.cas\.ts$/, /^server\/test-support\//, /^deploy\/test-db\//, /^deploy\/schema\//];

function fichiers(dossier: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(join(RACINE, dossier))) {
    if (nom === "node_modules") continue;
    const chemin = join(RACINE, dossier, nom);
    const rel = relative(RACINE, chemin);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiers(rel));
    else if (/\.(ts|mjs|js)$/.test(nom) && !HORS.some(h => h.test(rel))) sortie.push(rel);
  }
  return sortie;
}

/** Le texte entre une parenthèse ouvrante (à `debut`) et la fermante qui lui répond. */
function entreParentheses(texte: string, debut: number): string {
  let profondeur = 0;
  for (let i = debut; i < texte.length; i++) {
    if (texte[i] === "(") profondeur++;
    else if (texte[i] === ")" && --profondeur === 0) return texte.slice(debut, i + 1);
  }
  return texte.slice(debut);
}

type Ecriture = { fichier: string; ligne: number; table: string; texte: string };

function ecritures(): Ecriture[] {
  const sortie: Ecriture[] = [];
  const sqlTables = TABLES_A_PROVENANCE.join("|");
  const reSql = new RegExp(`INSERT\\s+(?:IGNORE\\s+)?INTO\\s+\`?(${sqlTables})\`?(?![\\w])`, "g");
  const reDrizzle = new RegExp(`\\.insert\\(\\s*(${DRIZZLE_A_PROVENANCE.join("|")})\\s*\\)\\s*\\.values\\(`, "g");
  for (const fichier of DOSSIERS.flatMap(fichiers)) {
    const texte = readFileSync(join(RACINE, fichier), "utf8");
    const ligneDe = (i: number) => texte.slice(0, i).split("\n").length;
    for (const m of texte.matchAll(reSql)) {
      const apres = texte.slice(m.index! + m[0].length);
      const colonnes = /^\s*\(/.test(apres) ? entreParentheses(apres, apres.indexOf("(")) : "(aucune liste de colonnes)";
      // Une liste de colonnes construite (`${cols…}`, scripts de nettoyage) : la provenance se lit
      // dans la construction, juste avant.
      const contexte = colonnes.includes("${") ? texte.slice(Math.max(0, m.index! - 800), m.index!) : "";
      sortie.push({ fichier, ligne: ligneDe(m.index!), table: m[1], texte: contexte + colonnes });
    }
    for (const m of texte.matchAll(reDrizzle)) {
      const debut = m.index! + m[0].length - 1;
      sortie.push({ fichier, ligne: ligneDe(m.index!), table: m[1], texte: entreParentheses(texte, debut) });
    }
  }
  return sortie;
}

describe("lot N4b : chaque écriture d'un lien pose sa provenance", () => {
  const toutes = ecritures();

  it("trouve les écritures (le test lit bien le code)", () => {
    expect(toutes.length).toBeGreaterThan(20);
  });

  it("chaque écriture nomme la provenance", () => {
    const muettes = toutes
      .filter(e => !/provenance|avecProvenance\(/.test(e.texte))
      .map(e => `${e.fichier}:${e.ligne} (${e.table})`);
    expect(muettes).toEqual([]);
  });

  it("chaque fichier qui écrit est inventorié avec ses sigles, et l'inventaire ne garde pas de fichier qui n'écrit plus", () => {
    const quiEcrivent = [...new Set(toutes.map(e => e.fichier))].sort();
    const inventories = Object.entries(ECRITURES_DE_PROVENANCE)
      .filter(([, e]) => e.ecrit === "insert")
      .map(([f]) => f)
      .sort();
    expect(quiEcrivent).toEqual(inventories);
  });

  it("chaque fichier inventorié pose les sigles annoncés", () => {
    const manquants: string[] = [];
    for (const [fichier, e] of Object.entries(ECRITURES_DE_PROVENANCE)) {
      const texte = readFileSync(join(RACINE, fichier), "utf8");
      for (const s of e.sigles) if (!EXPRESSIONS_DU_SIGLE[s].test(texte)) manquants.push(`${fichier} : ${s}`);
    }
    expect(manquants).toEqual([]);
  });

  it("un formulaire ouvert à tout compte pose V pour un administrateur, P pour un autre compte", () => {
    expect(PROVENANCE_DE_L_ECRITURE).toMatchObject({ formulaireAdministration: "V", lotus: "L", notesDeTed: "N", proposition: "P", importSansPreuve: "B" });
    expect(provenanceDuFormulaire({ role: "admin" })).toBe("V");
    expect(provenanceDuFormulaire({ role: "user" })).toBe("P");
    expect(provenanceDuFormulaire(null)).toBe("P");
  });
});
