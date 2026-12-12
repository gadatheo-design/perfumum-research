/**
 * La table du fil d'Ariane de l'en-tête, produite à partir du plan (lot E, étape 7).
 *
 *   pnpm fil-ariane              écrit client/src/config/filAriane.json
 *   pnpm fil-ariane --verifier   n'écrit rien ; code 1 si le fichier versionné n'est pas à jour
 *
 * Une seule source, lue sans rien lancer : `docs/plan-du-site.tsv`. Pour
 * chaque page que le site garde (sort « menu », « rubrique » ou
 * « hors-menu »), le fichier produit donne son adresse canonique, son titre
 * et son parent :
 *
 *   - une page publique a pour parent la page de sa rubrique
 *     (`/rubriques/<nom>`), qui porte le nom de la rubrique ;
 *   - une page d'administration a pour parent le tableau de bord (`/admin`) ;
 *   - l'accueil, le tableau de bord et les sept pages de rubrique n'ont pas
 *     de parent.
 *
 * Le fil d'une page est donc : Accueil › sa rubrique › son titre. Une
 * adresse que le plan ne garde pas (redirigée, inconnue) n'a pas de fil.
 *
 * Le client ne lit pas le tableur : il lit ce fichier
 * (client/src/lib/filAriane.ts). Le fichier produit ne se modifie pas à la
 * main : `server/fil-ariane.test.ts` le compare à ce que ce script produit.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RUBRIQUES_PUBLIQUES, RUBRIQUE_ADMIN, estGardee, lirePlan, type LignePlan } from "../server/test-support/plan-du-site";
import { slugDeRubrique } from "./rubriques";

export const PLAN_PATH = path.join("docs", "plan-du-site.tsv");
export const FIL_ARIANE_PATH = path.join("client", "src", "config", "filAriane.json");

/** L'accueil du site et celui de l'administration : ni l'un ni l'autre n'a de parent. */
export const ACCUEIL = "/";
export const ACCUEIL_ADMIN = "/admin";

export type PageDuFil = { adresse: string; titre: string; parent?: string };

const LISEZ_MOI =
  "Table du fil d'Ariane de l'en-tête. Fichier produit par « pnpm fil-ariane » à partir de docs/plan-du-site.tsv : ne pas le modifier à la main (tools/fil-ariane.ts).";

export const pageDeRubrique = (nom: string) => `/rubriques/${slugDeRubrique(nom)}`;

export function construireFilAriane(lignes: LignePlan[]): { pages: PageDuFil[]; erreurs: string[] } {
  const erreurs: string[] = [];
  const pages: PageDuFil[] = RUBRIQUES_PUBLIQUES.map(nom => ({ adresse: pageDeRubrique(nom), titre: nom }));
  const vues = new Map<string, number>(pages.map(page => [page.adresse, 0]));

  for (const ligne of lignes.filter(estGardee)) {
    const adresse = ligne.adresseCanonique;
    if (vues.has(adresse)) {
      erreurs.push(`ligne ${ligne.ligne} : ${adresse} est déjà décrite${vues.get(adresse) ? ` ligne ${vues.get(adresse)}` : " (page de rubrique)"}`);
      continue;
    }
    vues.set(adresse, ligne.ligne);
    if (!ligne.titre.trim()) erreurs.push(`ligne ${ligne.ligne} : ${adresse} n'a pas de titre`);

    const publique = (RUBRIQUES_PUBLIQUES as readonly string[]).includes(ligne.rubrique);
    if (!publique && ligne.rubrique !== RUBRIQUE_ADMIN) {
      erreurs.push(`ligne ${ligne.ligne} : ${adresse} est rangée dans « ${ligne.rubrique} », qui n'est pas une rubrique du plan`);
      continue;
    }
    const parent = adresse === ACCUEIL || adresse === ACCUEIL_ADMIN ? undefined : publique ? pageDeRubrique(ligne.rubrique) : ACCUEIL_ADMIN;
    pages.push(parent === undefined ? { adresse, titre: ligne.titre } : { adresse, titre: ligne.titre, parent });
  }

  // Un parent est toujours une page de la table.
  for (const page of pages) {
    if (page.parent !== undefined && !vues.has(page.parent)) erreurs.push(`${page.adresse} a pour parent ${page.parent}, que le plan ne garde pas`);
  }
  return { pages, erreurs };
}

/** Le texte du fichier : une page par ligne, pour que la table se relise et se compare. */
export function ecrireFilAriane(pages: PageDuFil[]): string {
  return `{\n  "_lisezMoi": ${JSON.stringify(LISEZ_MOI)},\n  "pages": [\n${pages.map(page => `    ${JSON.stringify(page)}`).join(",\n")}\n  ]\n}\n`;
}

/** Le fichier que le dépôt devrait porter, d'après le plan. */
export function filArianeAttendu(root: string): { pages: PageDuFil[]; erreurs: string[]; texte: string } {
  const { lignes } = lirePlan(fs.readFileSync(path.join(root, PLAN_PATH), "utf8"));
  const resultat = construireFilAriane(lignes);
  return { ...resultat, texte: ecrireFilAriane(resultat.pages) };
}

function main(): number {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const verifier = process.argv.includes("--verifier");
  const { pages, erreurs, texte } = filArianeAttendu(root);
  if (erreurs.length > 0) {
    console.error(`La table du fil d'Ariane ne peut pas être produite :\n${erreurs.map(erreur => `  - ${erreur}`).join("\n")}`);
    return 1;
  }
  const fichier = path.join(root, FIL_ARIANE_PATH);
  const actuel = fs.existsSync(fichier) ? fs.readFileSync(fichier, "utf8") : "";
  const compte = `${pages.length} pages`;
  if (actuel === texte) {
    console.log(`${FIL_ARIANE_PATH} est à jour : ${compte}.`);
    return 0;
  }
  if (verifier) {
    console.error(`${FIL_ARIANE_PATH} n'est pas à jour : relancer « pnpm fil-ariane ».`);
    return 1;
  }
  fs.writeFileSync(fichier, texte);
  console.log(`${FIL_ARIANE_PATH} écrit : ${compte}.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
