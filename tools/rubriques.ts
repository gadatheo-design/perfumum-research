/**
 * Les pages de rubrique du site, produites à partir du plan (lot E, étape 6).
 *
 *   pnpm rubriques              écrit client/src/config/rubriques.json
 *   pnpm rubriques --verifier   n'écrit rien ; code 1 si le fichier versionné n'est pas à jour
 *
 * Une seule source, lue sans rien lancer : `docs/plan-du-site.tsv`. Pour
 * chacune des sept rubriques publiques, le fichier produit donne les pages
 * que la page de rubrique (`/rubriques/<nom>`) doit lister : les lignes de
 * sort « menu » et « rubrique », avec leur adresse canonique, leur titre et
 * leur niveau de lecture, dans l'ordre du tableur.
 *
 * Le client ne lit pas le tableur : il lit ce fichier. Aucun compte n'y est
 * écrit ; la page compte ce qu'elle liste.
 *
 * Le fichier produit ne se modifie pas à la main : `server/rubriques.test.ts`
 * le compare à ce que ce script produit.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RUBRIQUES_PUBLIQUES, lirePlan, type LignePlan } from "../server/test-support/plan-du-site";

export const PLAN_PATH = path.join("docs", "plan-du-site.tsv");
export const RUBRIQUES_PATH = path.join("client", "src", "config", "rubriques.json");

/** Les sorts qu'une page de rubrique liste. */
export const SORTS_LISTES = ["menu", "rubrique"] as const;

export type PageDeRubrique = { adresse: string; titre: string; niveau: string; sort: string };
export type Rubrique = { nom: string; slug: string; pages: PageDeRubrique[] };

const LISEZ_MOI =
  "Pages de rubrique du site. Fichier produit par « pnpm rubriques » à partir de docs/plan-du-site.tsv : ne pas le modifier à la main (tools/rubriques.ts).";

/** « Plantes et terroirs » → `plantes-et-terroirs` : le nom de la rubrique dans l'adresse de sa page. */
export const slugDeRubrique = (nom: string) =>
  nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export function construireRubriques(lignes: LignePlan[]): { rubriques: Rubrique[]; erreurs: string[] } {
  const erreurs: string[] = [];
  const rubriques = RUBRIQUES_PUBLIQUES.map(nom => {
    const pages = lignes
      .filter(ligne => ligne.rubrique === nom && (SORTS_LISTES as readonly string[]).includes(ligne.sort))
      .map(ligne => {
        // Une adresse à paramètre ne peut pas être un lien de liste.
        if (ligne.adresseCanonique.includes(":")) {
          erreurs.push(`ligne ${ligne.ligne} : ${ligne.adresseCanonique} porte un paramètre et ne peut pas être listée sur une page de rubrique`);
        }
        return { adresse: ligne.adresseCanonique, titre: ligne.titre, niveau: ligne.niveau, sort: ligne.sort };
      });
    if (pages.length === 0) erreurs.push(`la rubrique « ${nom} » n'a aucune page à lister`);
    return { nom, slug: slugDeRubrique(nom), pages };
  });
  return { rubriques, erreurs };
}

/** Le texte du fichier : une page par ligne, pour que la table se relise et se compare. */
export function ecrireRubriques(rubriques: Rubrique[]): string {
  const rubrique = ({ nom, slug, pages }: Rubrique) =>
    `    {\n      "nom": ${JSON.stringify(nom)},\n      "slug": ${JSON.stringify(slug)},\n      "pages": [\n${pages
      .map(page => `        ${JSON.stringify(page)}`)
      .join(",\n")}\n      ]\n    }`;
  return `{\n  "_lisezMoi": ${JSON.stringify(LISEZ_MOI)},\n  "rubriques": [\n${rubriques.map(rubrique).join(",\n")}\n  ]\n}\n`;
}

/** Le fichier que le dépôt devrait porter, d'après le plan. */
export function rubriquesAttendues(root: string): { rubriques: Rubrique[]; erreurs: string[]; texte: string } {
  const { lignes } = lirePlan(fs.readFileSync(path.join(root, PLAN_PATH), "utf8"));
  const resultat = construireRubriques(lignes);
  return { ...resultat, texte: ecrireRubriques(resultat.rubriques) };
}

function main(): number {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const verifier = process.argv.includes("--verifier");
  const { rubriques, erreurs, texte } = rubriquesAttendues(root);
  if (erreurs.length > 0) {
    console.error(`Les pages de rubrique ne peuvent pas être produites :\n${erreurs.map(erreur => `  - ${erreur}`).join("\n")}`);
    return 1;
  }
  const fichier = path.join(root, RUBRIQUES_PATH);
  const actuel = fs.existsSync(fichier) ? fs.readFileSync(fichier, "utf8") : "";
  const compte = `${rubriques.length} rubriques, ${rubriques.reduce((somme, { pages }) => somme + pages.length, 0)} pages listées`;
  if (actuel === texte) {
    console.log(`${RUBRIQUES_PATH} est à jour : ${compte}.`);
    return 0;
  }
  if (verifier) {
    console.error(`${RUBRIQUES_PATH} n'est pas à jour : relancer « pnpm rubriques ».`);
    return 1;
  }
  fs.writeFileSync(fichier, texte);
  console.log(`${RUBRIQUES_PATH} écrit : ${compte}.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
