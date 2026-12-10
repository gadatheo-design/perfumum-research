/**
 * Les marges sur téléphone (lot E, retouches de l'étape 7).
 *
 * Avant l'étape 7, `mobile-touch.css` n'était dans aucune couche : sous
 * 640 px, sa règle donnait à `.container` 1,5 rem de marge de côté et à
 * `.grid` 1,5 rem entre deux cartes. Mise en couche, elle a cédé devant les
 * règles hors couche de `client/src/index.css` : 0,75 rem de côté, 1 rem
 * entre deux cartes. Les pages ont perdu leurs marges sur téléphone.
 *
 * La règle : jusqu'à 640 px de large, ce sont les règles d'`index.css` qui
 * donnent 1,5 rem et 1,5 rem. Au-delà, rien ne change.
 *
 * Ce test rejoue la cascade des règles hors couche d'`index.css` — celles
 * qui l'emportent sur toute couche et sur toute classe Tailwind. Le
 * garde-fou mesure le résultat dans Chromium, à 390 px.
 */
import fs from "node:fs";
import path from "node:path";
import postcss, { type AtRule, type Rule } from "postcss";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const feuille = postcss.parse(fs.readFileSync(path.join(root, "client", "src", "index.css"), "utf8"));

/** Les conditions qui entourent une règle, de la plus proche à la plus lointaine. */
function enveloppes(regle: Rule): AtRule[] {
  const trouvees: AtRule[] = [];
  for (let parent = regle.parent; parent && parent.type !== "root"; parent = parent.parent) {
    if (parent.type === "atrule") trouvees.push(parent as AtRule);
  }
  return trouvees;
}

/** Une requête `@media` d'écran vaut-elle pour cette largeur ? Seules les largeurs sont lues. */
function vautPour(media: string, largeur: number): boolean {
  if (/\bprint\b/.test(media)) return false;
  // Une condition de pointeur ou de survol ne dit rien de la largeur : la règle ne vaut pas pour tous les écrans.
  if (/pointer|hover|orientation|prefers-/.test(media)) return false;
  const bornes = [...media.matchAll(/\((min|max)-width:\s*([\d.]+)px\)/g)];
  if (bornes.length === 0) throw new Error(`requête @media non comprise : ${media}`);
  return bornes.every(([, sens, valeur]) => (sens === "min" ? largeur >= Number(valeur) : largeur <= Number(valeur)));
}

/**
 * La valeur que les règles hors couche d'`index.css` donnent à une propriété, pour un sélecteur nu et une largeur
 * d'écran : la dernière déclaration qui vaut l'emporte (même spécificité, aucune n'est `!important`).
 */
function valeurHorsCouche(selecteur: string, propriete: string, largeur: number): string | undefined {
  let valeur: string | undefined;
  feuille.walkRules(regle => {
    if (!regle.selectors.includes(selecteur)) return;
    const autour = enveloppes(regle);
    if (autour.some(atRule => atRule.name === "layer")) return;
    if (!autour.filter(atRule => atRule.name === "media").every(atRule => vautPour(atRule.params, largeur))) return;
    regle.walkDecls(propriete, declaration => {
      expect(declaration.important ?? false, `${selecteur} { ${propriete} } : aucune règle n'est !important`).toBe(false);
      valeur = declaration.value;
    });
  });
  return valeur;
}

describe("index.css : les marges d'une page sur téléphone", () => {
  it("le test lit bien la cascade : au-dessus de 640 px, les valeurs d'avant la retouche", () => {
    expect(valeurHorsCouche(".container", "padding-left", 700)).toBe("0.75rem");
    expect(valeurHorsCouche(".container", "padding-right", 700)).toBe("0.75rem");
    expect(valeurHorsCouche(".grid", "gap", 700)).toBe("1rem");
    expect(valeurHorsCouche(".container", "padding-left", 800)).toBe("1.5rem");
    expect(valeurHorsCouche(".container", "padding-left", 1280)).toBe("2rem");
  });

  // 320 et 360 px : les plus petits téléphones, où d'autres règles d'index.css resserraient encore la marge.
  it.each([320, 360, 375, 390, 414, 640])("à %i px : 1,5 rem de marge de côté pour .container", largeur => {
    expect(valeurHorsCouche(".container", "padding-left", largeur)).toBe("1.5rem");
    expect(valeurHorsCouche(".container", "padding-right", largeur)).toBe("1.5rem");
  });

  it.each([320, 360, 375, 390, 414, 640])("à %i px : 1,5 rem entre deux cartes d'une .grid", largeur => {
    expect(valeurHorsCouche(".grid", "gap", largeur)).toBe("1.5rem");
  });
});
