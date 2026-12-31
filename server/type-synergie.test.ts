/**
 * Lot N4 — une seule table pour la relation « la molécule A a une synergie avec la molécule B ».
 *
 * terpene_synergies est archivée et vidée ; ses synergies sont reportées dans molecule_synergies
 * (sans type, la description reprenant ses notes). Ses trois lecteurs lisent molecule_synergies.
 * La note de compatibilité (0 à 100, rouge, jaune, vert, sans source) n'est gardée que dans
 * l'archive : aucune réponse ni aucune page de synergie ne la montre, aucun type ne s'en déduit,
 * et aucune note par défaut (80, 75, 70) ne la remplace. Une page montre le type, ou « type non
 * précisé », et la description.
 *
 * Le test lit le code source : ni base, ni navigateur.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CLE_TYPE_NON_PRECISE,
  TYPES_SYNERGIE,
  TYPE_NON_PRECISE,
  cleTypeSynergie,
  libelleTypeSynergie,
} from "../shared/typeSynergie";

const root = path.resolve(import.meta.dirname, "..");

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

/** Le code sans ses commentaires de ligne ni de bloc (approximation suffisante ici). */
function sansCommentaires(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

describe("type d'une synergie (shared/typeSynergie.ts)", () => {
  it("une synergie sans type s'écrit « type non précisé »", () => {
    expect(TYPE_NON_PRECISE).toBe("type non précisé");
    expect(libelleTypeSynergie(null)).toBe(TYPE_NON_PRECISE);
    expect(libelleTypeSynergie(undefined)).toBe(TYPE_NON_PRECISE);
    expect(libelleTypeSynergie("")).toBe(TYPE_NON_PRECISE);
    expect(libelleTypeSynergie(CLE_TYPE_NON_PRECISE)).toBe(TYPE_NON_PRECISE);
  });

  it("un type garde son nom, avec une majuscule", () => {
    expect(libelleTypeSynergie("potentialisation")).toBe("Potentialisation");
    expect(libelleTypeSynergie("neutralisation")).toBe("Neutralisation");
  });

  it("la clé d'un filtre est le type, ou une clé à part qui n'est pas un type de la base", () => {
    for (const type of TYPES_SYNERGIE) expect(cleTypeSynergie(type)).toBe(type);
    expect(cleTypeSynergie(null)).toBe(CLE_TYPE_NON_PRECISE);
    expect(CLE_TYPE_NON_PRECISE).not.toBe("");
    expect((TYPES_SYNERGIE as readonly string[]).includes(CLE_TYPE_NON_PRECISE)).toBe(false);
  });

  it("les types sont ceux de la colonne molecule_synergies.type", () => {
    const schema = fs.readFileSync(path.join(root, "drizzle", "schema-modules", "molecules.ts"), "utf8");
    const colonne = schema.slice(schema.indexOf('mysqlTable("molecule_synergies"'));
    const enumeration = /mysqlEnum\("type", \[([^\]]+)\]\)/.exec(colonne);
    expect(enumeration).not.toBeNull();
    const types = enumeration![1].split(",").map(t => t.trim().replace(/^"|"$/g, ""));
    expect(types).toEqual([...TYPES_SYNERGIE]);
  });
});

describe("terpene_synergies n'est plus lue ni écrite (lot N4)", () => {
  it("aucun fichier de server/ ni de shared/ n'interroge terpene_synergies", () => {
    const trouves: string[] = [];
    for (const dossier of ["server", "shared"]) {
      for (const file of sourceFiles(path.join(root, dossier))) {
        // Le nom en clair de chaque table de la carte des références (lot D2a) : un libellé, pas une lecture.
        if (path.relative(root, file) === path.join("shared", "nomsDesTables.ts")) continue;
        const code = sansCommentaires(fs.readFileSync(file, "utf8"));
        // Un import inutilisé dans une longue liste ne lit rien : seuls comptent les usages.
        if (/\bterpeneSynergies\s*\.\s*\w+|\(\s*terpeneSynergies\s*[,)]|terpene_synergies/.test(code)) {
          trouves.push(path.relative(root, file));
        }
      }
    }
    expect(trouves).toEqual([]);
  });

  it("aucune note de compatibilité de synergie dans les lecteurs ni dans les pages", () => {
    const fichiers = [
      "server/db/accords.ts",
      "server/db/research_axes.ts",
      "client/src/components/SynergySuggestions.tsx",
      "client/src/pages/MatriceSynergies.tsx",
      "client/src/pages/SynergiesGraphVisualization.tsx",
      "client/src/pages/OutilFormulation.tsx",
    ];
    const trouves = fichiers.filter(f =>
      /compatibilityScore/.test(sansCommentaires(fs.readFileSync(path.join(root, f), "utf8")))
    );
    // tabacs.ts garde la note des interactions moléculaires (une autre table) : seule la fonction
    // des suggestions de formulation, qui lit les synergies, est vérifiée.
    const tabacs = fs.readFileSync(path.join(root, "server/db/tabacs.ts"), "utf8");
    const debut = tabacs.indexOf("export async function generateFormulationSuggestions");
    expect(debut).toBeGreaterThan(-1);
    const fin = tabacs.indexOf("\nexport ", debut + 1);
    if (/compatibilityScore/.test(sansCommentaires(tabacs.slice(debut, fin)))) {
      trouves.push("server/db/tabacs.ts (generateFormulationSuggestions)");
    }
    expect(trouves).toEqual([]);
  });
});
