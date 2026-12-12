/**
 * Lot L2, étape 1 : le script des axes (deploy/axes-ted.mjs), sans base.
 *
 * Il ajoute AX11 « Art olfactif et installations », renomme en AX12 le second
 * AX1 (« Variétés fantômes ») et range chaque thème sous son axe d'après le
 * fichier de correspondance. Ici : le plan qu'il calcule, et ses refus.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error — script .mjs sans déclarations de types
import { AX11, lireCorrespondance, parseArgs, planifier } from "../deploy/axes-ted.mjs";

const root = path.resolve(import.meta.dirname, "..");

const AXES = [
  { id: 1, code: "AX1", axis_code: "AX1", name: "Génomique olfactive" },
  { id: 2, code: "AX2", axis_code: "AX2", name: "Ethnobotanique" },
  { id: 3, code: "AX1-VF", axis_code: "AX1", name: "Variétés fantômes" },
];
const THEMES = [
  { id: 10, axis_code: "A1", name: "Archives" },
  { id: 11, axis_code: "B1", name: "Arts" },
  { id: 12, axis_code: "C1", name: "Capteurs" },
];

const tsv = (lignes: string[]) => ["theme_code\ttheme_nom\taxe_code\tremarque", ...lignes].join("\n");

describe("deploy/axes-ted.mjs : lecture des arguments et du fichier", () => {
  it("--liste par défaut, --appliquer pour écrire", () => {
    expect(parseArgs([]).appliquer).toBe(false);
    expect(parseArgs(["--liste"]).appliquer).toBe(false);
    expect(parseArgs(["--appliquer"]).appliquer).toBe(true);
    expect(parseArgs(["--inconnu"]).inconnus).toEqual(["--inconnu"]);
  });

  it("lit le fichier de correspondance : commentaires et lignes vides ignorés, axe vide = à remplir", () => {
    const lignes = lireCorrespondance(["# à valider par Ted", "", tsv(["A1\tArchives\tAX2\t", "B1\tArts\t\t"])].join("\n"));
    expect(lignes).toEqual([
      { ligne: 4, themeCode: "A1", axeCode: "AX2" },
      { ligne: 5, themeCode: "B1", axeCode: null },
    ]);
  });

  it("refuse un fichier sans l'en-tête attendu", () => {
    expect(() => lireCorrespondance("theme\taxe\nA1\tAX1")).toThrow(/en-tête/);
  });

  it("le fichier du dépôt se lit, et ne contient aucune ligne remplie tant que Ted ne l'a pas validé", () => {
    const texte = fs.readFileSync(path.join(root, "deploy/axes/correspondance-themes-axes.tsv"), "utf8");
    expect(lireCorrespondance(texte).filter((l: { axeCode: string | null }) => l.axeCode)).toEqual([]);
  });
});

describe("deploy/axes-ted.mjs : le plan", () => {
  const etat = () => ({ axes: AXES.map(a => ({ ...a })), themes: THEMES.map(t => ({ ...t })), themeAxe: [] as any[] });

  it("ajoute AX11 et renomme en AX12 le second AX1, celui des variétés fantômes", () => {
    const plan = planifier(etat(), []);
    expect(plan.erreurs).toEqual([]);
    expect(plan.actions).toEqual([
      { type: "creer_axe", valeurs: AX11 },
      { type: "renommer_axe", id: 3, avant: { code: "AX1-VF", axis_code: "AX1" }, apres: { code: "AX12", axis_code: "AX12" }, nom: "Variétés fantômes" },
    ]);
    expect(AX11).toMatchObject({ code: "AX11", axis_code: "AX11", name: "Art olfactif et installations" });
  });

  it("range les thèmes, y compris sous AX11 et AX12 avant qu'ils existent ; liste ceux qui restent à ranger", () => {
    const plan = planifier(etat(), [
      { ligne: 2, themeCode: "A1", axeCode: "AX12" },
      { ligne: 3, themeCode: "B1", axeCode: "AX11" },
      { ligne: 4, themeCode: "C1", axeCode: null },
    ]);
    expect(plan.erreurs).toEqual([]);
    expect(plan.actions.filter((a: { type: string }) => a.type === "ranger_theme")).toEqual([
      { type: "ranger_theme", themeId: 10, themeCode: "A1", axeCode: "AX12", avant: null },
      { type: "ranger_theme", themeId: 11, themeCode: "B1", axeCode: "AX11", avant: null },
    ]);
    expect(plan.nonRanges).toEqual(["C1"]);
  });

  it("AX1, après le renommage, désigne le premier axe seulement", () => {
    const plan = planifier(etat(), [{ ligne: 2, themeCode: "A1", axeCode: "AX1" }]);
    expect(plan.erreurs).toEqual([]);
    expect(plan.actions.at(-1)).toEqual({ type: "ranger_theme", themeId: 10, themeCode: "A1", axeCode: "AX1", avant: null });
  });

  it("ne refait rien quand tout est déjà en place, et archive avant de changer un rangement", () => {
    const deja = {
      axes: [
        { id: 1, code: "AX1", axis_code: "AX1", name: "Génomique olfactive" },
        { id: 3, code: "AX12", axis_code: "AX12", name: "Variétés fantômes" },
        { id: 4, code: "AX11", axis_code: "AX11", name: "Art olfactif et installations" },
      ],
      themes: THEMES,
      themeAxe: [{ id: 7, thematic_axis_id: 10, research_axis_id: 1 }],
    };
    expect(planifier(deja, [{ ligne: 2, themeCode: "A1", axeCode: "AX1" }]).actions).toEqual([]);
    const change = planifier(deja, [{ ligne: 2, themeCode: "A1", axeCode: "AX12" }]);
    expect(change.actions).toEqual([
      { type: "ranger_theme", themeId: 10, themeCode: "A1", axeCode: "AX12", avant: { id: 7, thematic_axis_id: 10, research_axis_id: 1 } },
    ]);
  });

  it("refuse : thème ou axe inconnu, thème rangé deux fois, AX12 déjà pris, AX11 portant un autre nom", () => {
    const plan = planifier(etat(), [
      { ligne: 2, themeCode: "Z9", axeCode: "AX1" },
      { ligne: 3, themeCode: "A1", axeCode: "AX99" },
      { ligne: 4, themeCode: "B1", axeCode: "AX2" },
      { ligne: 5, themeCode: "B1", axeCode: "AX1" },
    ]);
    expect(plan.erreurs).toEqual([
      "ligne 2 : thème « Z9 » inconnu",
      "ligne 3 : axe « AX99 » inconnu",
      "ligne 5 : thème « B1 » déjà rangé ligne 4",
    ]);
    const pris = etat();
    pris.axes.push({ id: 5, code: "AX12", axis_code: "AX12", name: "Autre chose" });
    expect(planifier(pris, []).erreurs).toEqual(["AX12 est déjà pris par « Autre chose » (id 5) : le second AX1 ne peut pas y être renommé"]);
    const autre = etat();
    autre.axes.push({ id: 6, code: "AX11", axis_code: "AX11", name: "Autre chose" });
    expect(planifier(autre, []).erreurs).toEqual(["AX11 existe déjà sous le nom « Autre chose » (id 6) : à trancher avec Ted"]);
  });

  it("ne renomme rien quand le second AX1 n'est pas celui des variétés fantômes", () => {
    const e = etat();
    e.axes[2].name = "Autre axe";
    expect(planifier(e, []).erreurs).toEqual([
      "deux axes portent AX1 et aucun n'est « Variétés fantômes » (ids 1, 3) : à trancher avec Ted",
    ]);
  });
});
