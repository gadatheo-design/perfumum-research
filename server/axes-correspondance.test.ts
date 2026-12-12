/**
 * Axes : la correspondance thèmes → axes validée par Ted le 12.12.2026
 * (deploy/axes/correspondance-themes-axes.tsv, lue par deploy/axes-ted.mjs).
 *
 * Le fichier du dépôt doit se lire avec la fonction du script, sans erreur
 * d'en-tête, et ranger chacun des 27 thèmes une seule fois sous un axe de
 * AX1 à AX12.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error — script .mjs sans déclarations de types
import { FICHIER_PAR_DEFAUT, lireCorrespondance } from "../deploy/axes-ted.mjs";

type Ligne = { ligne: number; themeCode: string; axeCode: string | null };

const root = path.resolve(import.meta.dirname, "..");
const texte = fs.readFileSync(path.join(root, FICHIER_PAR_DEFAUT), "utf8");

describe("deploy/axes/correspondance-themes-axes.tsv : la correspondance validée", () => {
  it("se lit avec lireCorrespondance, sans erreur d'en-tête", () => {
    expect(() => lireCorrespondance(texte)).not.toThrow();
  });

  it("compte 27 thèmes, chacun rangé une seule fois", () => {
    const lignes: Ligne[] = lireCorrespondance(texte);
    expect(lignes).toHaveLength(27);
    const codes = lignes.map(l => l.themeCode);
    expect(codes.every(c => c && c.length > 0)).toBe(true);
    expect(new Set(codes).size).toBe(27);
  });

  it("range chaque thème sous un axe entre AX1 et AX12", () => {
    const lignes: Ligne[] = lireCorrespondance(texte);
    const horsBornes = lignes.filter(l => !/^AX([1-9]|1[0-2])$/.test(l.axeCode ?? ""));
    expect(horsBornes).toEqual([]);
  });

  it("chaque ligne a quatre colonnes séparées par une tabulation", () => {
    const lignes = texte.split(/\r?\n/).filter(l => l.trim() && !l.trimStart().startsWith("#"));
    for (const l of lignes) expect(l.split("\t"), l).toHaveLength(4);
  });

  it("dit en tête qui l'a validée, et quand", () => {
    expect(texte).toMatch(/^# Validé par Ted le 12\.12\.2026 \(proposition de Cowork du 11\.12\)\.$/m);
  });
});
