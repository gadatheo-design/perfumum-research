/**
 * Taille des lignes de la base « à l'échelle » (lot P, suite du 12.12).
 *
 * Une ligne synthétique est courte : « description-7 », « notes-7 ». La vraie
 * base a des textes longs, et une réponse qui rend une table entière y pèse
 * bien plus lourd. Le profil (echelle-reelle.json, `octetsParLigne`) donne,
 * par table, la taille moyenne d'une ligne réelle, toutes colonnes, en JSON.
 * Le chargeur allonge les textes libres de chaque ligne jusqu'à cette taille.
 *
 * Seuls les textes libres s'allongent (description, notes, résumé…) : ni un
 * identifiant, ni un nom, ni un code, ni une étiquette (famille, classe,
 * profil olfactif, origine), ni une colonne que le code interprète
 * (numéro CAS, adresse, DOI…), ni une colonne d'index unique. Le JSON n'est
 * touché que dans une colonne de vecteur (`embedding_vector`…), quand les
 * textes ne suffisent pas : elle reçoit un tableau de nombres, ce que le code
 * y lit. Le remplissage est en ASCII : un caractère ajouté pèse un octet.
 */

export const REMPLISSAGE = "texte synthetique de remplissage, pour la mesure du poids des reponses. ";

const TEXTES = new Set(["text", "tinytext", "mediumtext", "longtext", "varchar", "char"]);
const CAPACITE_TEXTE = { tinytext: 255, text: 65535, mediumtext: 16_777_215, longtext: 4_294_967_295 };

/** Noms de colonne qui ne sont pas du texte libre, même longs. */
const NON_LIBRES =
  /(^|_)(id|ids|name|names|nom|title|titre|code|codes|slug|status|statut|type|kind|category|categorie|cas|smiles|inchi|inchikey|key|doi|pmid|isbn|issn|url|uri|link|href|email|lang|langue|locale|qid|color|couleur|country|pays|hash|token|version|unit|unite|formula|formule)$/i;

/** Poids d'une ligne en octets : ses colonnes, en JSON. */
export function tailleJson(colonnes, valeurs) {
  const ligne = {};
  colonnes.forEach((colonne, i) => {
    ligne[colonne.c] = valeurs[i];
  });
  return Buffer.byteLength(JSON.stringify(ligne), "utf8");
}

function capacite(colonne) {
  if (colonne.type in CAPACITE_TEXTE) return CAPACITE_TEXTE[colonne.type];
  return colonne.len ?? 0;
}

/**
 * Mots d'un nom de colonne qui disent une étiquette, même rangée en `text` :
 * famille, classe, profil olfactif, origine… Sur la vraie base, ces colonnes
 * ont peu de valeurs distinctes, et les pages en tirent leurs listes de
 * filtres. Allongées, chaque ligne synthétique y ajouterait une valeur longue.
 */
const MOTS_D_ETIQUETTE = new Set([
  "family", "famille", "class", "classe", "category", "categorie", "genus", "genre", "species", "subspecies",
  "order", "ordre", "kingdom", "division", "origin", "origine", "region", "country", "pays", "profile", "profil",
  "tag", "tags", "emotion", "gamme",
]);

/** Mots d'un nom de colonne, qu'il soit écrit en camelCase ou en snake_case. */
function mots(nom) {
  return nom.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().split(/_+/).filter(Boolean);
}

function estLibre(colonne, ecartees) {
  if (!TEXTES.has(colonne.type) || ecartees.has(colonne.c)) return false;
  if (/(_id|Id)$/.test(colonne.c) || NON_LIBRES.test(colonne.c)) return false;
  if (mots(colonne.c).some(mot => MOTS_D_ETIQUETTE.has(mot))) return false;
  // Un varchar court est un code ou une étiquette, pas un texte.
  return capacite(colonne) >= 100;
}

/** Colonne JSON qui porte un vecteur de nombres. */
const VECTEUR = /(^|_)(vector|vecteur|embedding|embeddings)(_|$)/i;

/** Un tableau de nombres en JSON, de `n` caractères au plus (2 au moins). */
function vecteur(n) {
  const nombres = [];
  let taille = 2;
  for (let k = 0; ; k++) {
    const nombre = (((k * 37) % 1000) / 1000).toFixed(3);
    const ajout = nombre.length + (nombres.length ? 1 : 0);
    if (taille + ajout > n) break;
    nombres.push(nombre);
    taille += ajout;
  }
  return `[${nombres.join(",")}]`;
}

function allonger(texte, n) {
  let ajout = " ";
  while (ajout.length < n) ajout += REMPLISSAGE;
  return texte + ajout.slice(0, n);
}

/**
 * Rend une copie de `valeurs` dont les textes libres sont allongés, à parts
 * égales, jusqu'à ce que la ligne pèse `cible` octets en JSON. Une ligne déjà
 * assez lourde, ou sans texte libre, est rendue telle quelle.
 *
 * `options.ecartees` : noms de colonnes à ne pas toucher (index unique,
 * valeur que le code interprète).
 */
export function allongerLigne(colonnes, valeurs, cible, options = {}) {
  const ecartees = options.ecartees ?? new Set();
  const ligne = [...valeurs];
  let manque = cible - tailleJson(colonnes, ligne);
  if (manque <= 0) return ligne;

  let libres = colonnes
    .map((colonne, i) => ({ colonne, i }))
    .filter(({ colonne, i }) => estLibre(colonne, ecartees) && typeof ligne[i] === "string");

  while (manque > 0 && libres.length) {
    const part = Math.ceil(manque / libres.length);
    const restantes = [];
    for (const { colonne, i } of libres) {
      if (manque <= 0) break;
      const place = capacite(colonne) - ligne[i].length;
      const ajout = Math.min(part, place, manque);
      if (ajout > 0) {
        ligne[i] = allonger(ligne[i], ajout);
        manque -= ajout;
      }
      if (capacite(colonne) - ligne[i].length > 0) restantes.push({ colonne, i });
    }
    libres = restantes;
  }

  // Les textes ne suffisent pas : un vecteur, s'il y en a un, prend le reste.
  if (manque > 0) {
    const i = colonnes.findIndex(c => c.type === "json" && VECTEUR.test(c.c) && !ecartees.has(c.c));
    if (i >= 0) {
      const avant = typeof ligne[i] === "string" ? ligne[i].length : 2;
      ligne[i] = vecteur(avant + manque);
    }
  }
  return ligne;
}
