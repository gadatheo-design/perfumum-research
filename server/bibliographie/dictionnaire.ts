/**
 * Le dictionnaire du pilote de la littérature reliée (lot L, étape 2).
 *
 * Il répond à une seule question : cette phrase nomme-t-elle cette entité ? « Nommer » veut dire
 * porter un de ses noms, mot pour mot :
 *   - casse et accents ramenés, lettres grecques écrites en toutes lettres ;
 *   - frontières de mots : « linalool » n'est pas dans « dihydrolinalool » ;
 *   - un terme de moins de quatre caractères n'est pas cherché, ni un mot générique
 *     (MOTS_GENERIQUES) : ils nommeraient autre chose que l'entité.
 *
 * Rien n'est deviné : pas de racine, pas de pluriel, pas de proximité. Ce que le dictionnaire
 * refuse est gardé dans `exclus`, pour le rapport.
 */

export type TypeEntite = "plante" | "molecule" | "axe";

export type EntiteNommee = { type: TypeEntite; id: number; nom: string };

export type EntreeDictionnaire = EntiteNommee & { termes: readonly string[] };

export type Trouvee = { entite: EntiteNommee; /** Le terme du dictionnaire qui a été lu, tel qu'il est écrit dans la base. */ terme: string };

export type Exclu = { terme: string; raison: "court" | "generique" | "numerique"; type: TypeEntite; id: number };

/** Un terme plus court n'est pas cherché (lettres et chiffres comptés, sans les espaces). */
export const LONGUEUR_MINIMALE = 4;

/**
 * Mots qui, seuls, ne nomment pas une plante ou une molécule dans un article : matières et parties
 * de plante, classes chimiques, éléments et corps très communs, et quelques noms de plantes qui sont
 * aussi des mots courants en anglais (« rose » : « levels rose »). Écrits normalisés.
 * Un terme de plusieurs mots qui en contient un reste cherché (« rose de damas »).
 */
export const MOTS_GENERIQUES: readonly string[] = [
  // matières, extraits
  "eau", "water", "huile", "huiles", "oil", "oils", "huile essentielle", "essential oil", "essential oils",
  "extrait", "extract", "absolue", "absolute", "concrete", "resine", "resin", "gomme", "baume", "balsam",
  "cire", "miel", "honey", "lait", "milk", "sucre", "sugar", "alcool", "alcohol", "vinaigre", "vinegar",
  "fumee", "smoke", "cendre", "goudron", "encre", "colle", "glue", "poudre", "powder",
  // parties de plante et mots de botanique
  "plante", "plant", "plants", "arbre", "tree", "herbe", "herb", "herbs", "fleur", "fleurs", "flower", "flowers",
  "feuille", "feuilles", "leaf", "leaves", "fruit", "fruits", "graine", "graines", "seed", "seeds",
  "racine", "racines", "root", "roots", "ecorce", "bark", "bois", "wood", "tige", "stem", "bourgeon",
  "rhizome", "epice", "spice", "spices", "legume", "cereale", "grain", "grass", "moss", "mousse", "fern",
  // classes chimiques et mots de chimie
  "acide", "acid", "base", "ester", "esters", "ether", "cetone", "ketone", "aldehyde", "aldehydes",
  "terpene", "terpenes", "phenol", "phenols", "amine", "lactone", "oxide", "oxyde", "salt", "compound",
  "molecule", "polymer", "lipid", "protein", "enzyme", "sucres", "tanin", "tannin", "pigment", "solvent",
  "solvant", "metal", "mineral",
  // éléments et corps très communs
  "carbon", "carbone", "oxygen", "oxygene", "hydrogen", "hydrogene", "nitrogen", "azote", "soufre",
  "sulfur", "sulphur", "iron", "gold", "silver", "argent", "copper", "cuivre", "lead", "zinc", "sodium",
  "calcium", "potassium", "ammonia", "ozone", "methane", "ethanol", "methanol", "glucose", "carbon dioxide",
  // parfumerie
  "note", "notes", "accord", "parfum", "perfume", "fragrance", "arome", "aroma", "odeur", "odor", "odour",
  "musc", "musk", "ambre", "amber", "incense", "tabac", "tobacco",
  // noms de plantes qui sont aussi des mots courants, en anglais surtout (couleur, verbe, adjectif)
  "rose", "orange", "lime", "date", "mate", "sage", "balm", "elder", "savory", "plane", "rush", "broom",
  "flag", "dock", "mace", "caper", "cress", "mint", "bean", "beans", "rice", "corn", "pear", "plum",
  "palm", "pine", "violet", "lilac",
];

const GENERIQUES = new Set(MOTS_GENERIQUES);

const LETTRES_GRECQUES: Record<string, string> = {
  α: "alpha", β: "beta", γ: "gamma", δ: "delta", ε: "epsilon", ζ: "zeta", η: "eta", θ: "theta",
  κ: "kappa", λ: "lambda", μ: "mu", µ: "mu", ν: "nu", ξ: "xi", π: "pi", ρ: "rho", σ: "sigma",
  τ: "tau", φ: "phi", χ: "chi", ψ: "psi", ω: "omega",
};

/**
 * Casse et accents ramenés, lettres grecques écrites, tout ce qui n'est ni lettre ni chiffre
 * changé en espace : « α-Pinène » et « alpha pinene » deviennent le même texte.
 */
export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .replace(/[α-ωµ]/g, lettre => ` ${LETTRES_GRECQUES[lettre] ?? lettre} `)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const CAS = /^\d{2,7}-\d{2}-\d$/;

/** Un terme est-il cherché ? Sinon, pourquoi. */
export function termeAdmis(terme: string): { admis: true } | { admis: false; raison: Exclu["raison"] } {
  const normal = normaliser(terme);
  if (CAS.test(terme.trim())) return { admis: true };
  if (normal.replace(/ /g, "").length < LONGUEUR_MINIMALE) return { admis: false, raison: "court" };
  if (!/[a-z]/.test(normal)) return { admis: false, raison: "numerique" };
  if (GENERIQUES.has(normal)) return { admis: false, raison: "generique" };
  return { admis: true };
}

/** Abréviations après lesquelles un point ne finit pas la phrase, même devant une majuscule. */
const ABREVIATIONS = new Set([
  "al", "sp", "spp", "var", "subsp", "ssp", "cv", "fig", "figs", "eq", "ca", "cf", "vs", "no", "vol",
  "approx", "resp", "dr", "st", "mr", "mrs", "prof", "ed", "eds", "etc", "syn", "nov", "ex", "eg", "ie",
]);

/**
 * Découpe un texte en phrases. Une phrase finit par « . », « ! » ou « ? » suivi d'un espace et
 * d'une majuscule, d'un chiffre ou d'une ouverture ; un nombre (« 3.5 »), une abréviation
 * (« et al. », « sp. ») ou une initiale (« L. ») ne la finissent pas.
 */
export function decouperEnPhrases(texte: string): string[] {
  const propre = texte.replace(/\s+/g, " ").trim();
  if (!propre) return [];
  const morceaux = propre.split(/(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Þ0-9"'(«[])/u);
  const phrases: string[] = [];
  for (const morceau of morceaux) {
    const precedente = phrases[phrases.length - 1];
    if (precedente !== undefined && finitParUneAbreviation(precedente)) {
      phrases[phrases.length - 1] = `${precedente} ${morceau}`;
    } else {
      phrases.push(morceau);
    }
  }
  return phrases;
}

function finitParUneAbreviation(phrase: string): boolean {
  const dernier = /([\p{L}]+)\.$/u.exec(phrase)?.[1];
  if (!dernier) return false;
  // Une initiale : une seule lettre, en majuscule (« L. », « A. Smith »).
  if (dernier.length === 1 && dernier === dernier.toUpperCase()) return true;
  return ABREVIATIONS.has(dernier.toLowerCase());
}

type TermeIndexe = { mots: string[]; ecrit: string; entite: EntiteNommee };

export type Dictionnaire = {
  /** Toutes les entités nommées par la phrase, chacune une fois, dans l'ordre où elles y paraissent. */
  entitesNommees(phrase: string): Trouvee[];
  /** La phrase nomme-t-elle cette entité ? */
  nomme(phrase: string, entite: { type: TypeEntite; id: number }): boolean;
  /** Les termes refusés, avec la raison. */
  exclus: Exclu[];
  /** Nombre de termes cherchés. */
  termes: number;
};

/**
 * Bâtit le dictionnaire. Les termes sont rangés par leur premier mot : une phrase n'est comparée
 * qu'aux termes qui commencent par un de ses mots.
 */
export function construireDictionnaire(entrees: readonly EntreeDictionnaire[]): Dictionnaire {
  const index = new Map<string, TermeIndexe[]>();
  const exclus: Exclu[] = [];
  let termes = 0;
  for (const entree of entrees) {
    const entite: EntiteNommee = { type: entree.type, id: entree.id, nom: entree.nom };
    const vus = new Set<string>();
    for (const brut of entree.termes) {
      const ecrit = typeof brut === "string" ? brut.trim() : "";
      if (!ecrit) continue;
      const normal = normaliser(ecrit);
      if (!normal || vus.has(normal)) continue;
      vus.add(normal);
      const verdict = termeAdmis(ecrit);
      if (!verdict.admis) {
        exclus.push({ terme: ecrit, raison: verdict.raison, type: entree.type, id: entree.id });
        continue;
      }
      const mots = normal.split(" ");
      const liste = index.get(mots[0]);
      const terme = { mots, ecrit, entite };
      if (liste) liste.push(terme);
      else index.set(mots[0], [terme]);
      termes += 1;
    }
  }
  // Le terme le plus long d'abord : « linalool oxide » est lu avant « linalool ».
  for (const liste of index.values()) liste.sort((a, b) => b.mots.length - a.mots.length);

  function entitesNommees(phrase: string): Trouvee[] {
    const mots = normaliser(phrase).split(" ");
    const trouvees = new Map<string, Trouvee>();
    for (let position = 0; position < mots.length; position += 1) {
      const candidats = index.get(mots[position]);
      if (!candidats) continue;
      for (const candidat of candidats) {
        if (position + candidat.mots.length > mots.length) continue;
        let egal = true;
        for (let k = 1; k < candidat.mots.length; k += 1) {
          if (mots[position + k] !== candidat.mots[k]) {
            egal = false;
            break;
          }
        }
        if (!egal) continue;
        const cle = `${candidat.entite.type}:${candidat.entite.id}`;
        if (!trouvees.has(cle)) trouvees.set(cle, { entite: candidat.entite, terme: candidat.ecrit });
      }
    }
    return [...trouvees.values()];
  }

  return {
    entitesNommees,
    nomme: (phrase, entite) => entitesNommees(phrase).some(t => t.entite.type === entite.type && t.entite.id === entite.id),
    exclus,
    termes,
  };
}
