/**
 * Lot L0 : comparer des mots, pas des suites de lettres.
 *
 * La recherche générale (`globalSearch`), la recherche croisée (`crossSearch`) et le dictionnaire
 * (`olfactiveSynonyms.ts`) lisent ici, et ici seulement, ce que veut dire « ce texte porte ce mot » :
 * « oud » est dans « l'oud », pas dans « goudron ».
 *
 * Rien d'approché : ni faute corrigée, ni ressemblance. L'explorateur a sa propre règle, une inclusion
 * voulue pour chercher une graphie (`contient`, shared/formes.ts).
 */

/** Accents, et voyelles arabes brèves (avec l'allongement ـ), une fois le texte décomposé. */
const SIGNES = /[\u0300-\u036f\u064b-\u0652\u0670\u0640]/g;
/** Écritures sans espaces entre les mots, et arabe, dont l'article et les prépositions se collent au mot. */
const COLLE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Arabic}]/u;
const LETTRE = /[\p{L}\p{N}]/gu;
/** Avec les voyelles qui s'écrivent en signes (devanagari). */
const LETTRE_OU_SIGNE = /[\p{L}\p{M}\p{N}]/gu;
const LATINE_OU_CHIFFRE = /[\p{Script=Latin}\p{N}]/u;
/** Ce qui, collé à une suite de lettres, montre que le mot continue. */
const SUITE = "[\\p{L}\\p{M}\\p{N}]";
const OUTILS = new Set("les des une aux sur par pour avec dans the and for with von der die das del las los".split(" "));

/** Minuscules, une seule apostrophe ; les accents restent. */
const minuscules = (t: string): string => t.normalize("NFC").toLowerCase().replace(/[’ʼ]/g, "'").trim();

/** Minuscules, sans accents ni voyelles arabes. */
export const plier = (t: string | null | undefined): string =>
  minuscules(t ?? "").normalize("NFD").replace(SIGNES, "").normalize("NFC");

/** Un mot déjà plié, sans la marque du pluriel ni du féminin en -ée. Trois lettres au plus : tel quel. */
const radical = (mot: string): string => {
  const singulier = mot.length > 3 ? mot.replace(/[sx]$/u, "") : mot;
  return singulier.length >= 6 ? singulier.replace(/ee$/u, "e") : singulier;
};

/** La même forme pour « roses » et « rose », « boisée » et « boisé ». */
export const forme = (t: string): string => plier(t).split(/\s+/).map(radical).join(" ");

/** Un mot latin compte à partir de trois lettres et s'il n'est pas un mot-outil ; dans une autre écriture, dès le premier signe. */
export function compte(mot: string): boolean {
  const lettres = mot.match(LETTRE) ?? [];
  if (lettres.some(c => !LATINE_OU_CHIFFRE.test(c))) return true;
  return lettres.length >= 3 && !OUTILS.has(minuscules(mot));
}

interface Texte {
  minuscules: string;
  plie: string;
}
const lire = (t: string | null | undefined): Texte => ({ minuscules: minuscules(t ?? ""), plie: plier(t) });

export type Presence = 0 | 2 | 3;
const echapper = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function motif(terme: string): (texte: Texte) => Presence {
  // « thé » plié devient l'article anglais « the » : un tel mot se cherche avec ses accents.
  const avecAccents = !OUTILS.has(minuscules(terme)) && OUTILS.has(plier(terme));
  const cherche = avecAccents ? minuscules(terme) : plier(terme);
  if (!cherche) return () => 0;
  if (COLLE.test(cherche)) return texte => (texte.plie.includes(cherche) ? 3 : 0);

  const mots = cherche.split(/\s+/);
  const radicaux = mots.map(radical);
  // Le radical, et ce que `forme` lui aurait ôté.
  const entiers = radicaux.map(r => `${echapper(r)}${r.length >= 5 && r.endsWith("e") ? "e?" : ""}[sx]?`);
  const entier = new RegExp(`(?<!${SUITE})${entiers.join("\\s+")}(?!${SUITE})`, "u");
  const debut = (cherche.match(LETTRE_OU_SIGNE) ?? []).length >= 4 ? new RegExp(`(?<!${SUITE})${mots.map(echapper).join("\\s+")}`, "u") : null;
  return texte => {
    const t = avecAccents ? texte.minuscules : texte.plie;
    if (!t.includes(radicaux[0])) return 0; // la plupart des textes s'arrêtent ici
    return entier.test(t) ? 3 : debut?.test(t) ? 2 : 0;
  };
}

/** 3 : le terme est un mot entier du texte ; 2 : il en commence un (quatre lettres ou plus) ; 0 : rien. */
export const trouve = (texte: string | null | undefined, terme: string): Presence => motif(terme)(lire(texte));

/** Un prédicat « l'un de ces termes est dans ce texte », les termes préparés une fois pour toutes les lignes. */
export function porteUnDe(termes: readonly string[]): (texte: string | null | undefined) => boolean {
  const motifs = termes.map(motif);
  return texte => {
    if (!texte) return false;
    const t = lire(texte);
    return motifs.some(m => m(t) > 0);
  };
}

/** Une requête se lit jusque-là : au-delà, chaque mot de plus se comparerait à toutes les lignes, dans le serveur. */
export const REQUETE_MAX = 200;

/** Hors résultat. */
export const HORS_RESULTAT = 99;

export interface Classement {
  /**
   * Plus petit, meilleur. La requête : 1 nom identique, 2 mot du nom, 3 début d'un mot du nom, 4 et 5
   * de même dans un champ secondaire. Un terme ajouté : 6 mot du nom, 7 mot d'un champ secondaire,
   * 8 et 9 débuts de mot. 99 : rien.
   */
  rang: number;
  /** Le terme qui a donné ce rang. */
  terme: string;
}

/** Classe des lignes (le nom d'abord, puis les champs secondaires) pour une requête et ses termes. */
export function classeur(requete: string, termes: readonly string[]): (champs: ReadonlyArray<string | null | undefined>) => Classement {
  const identique = plier(requete);
  const laRequete = motif(requete);
  const lesTermes = termes.map(terme => ({ terme, dans: motif(terme) }));
  return champs => {
    const [nom, ...reste] = champs.map(lire);
    const meilleur = (dans: (t: Texte) => Presence) => reste.reduce<Presence>((max, t) => (max === 3 ? max : (Math.max(max, dans(t)) as Presence)), 0);
    if (identique && nom.plie === identique) return { rang: 1, terme: requete };
    const auNom = laRequete(nom);
    if (auNom) return { rang: auNom === 3 ? 2 : 3, terme: requete };
    const ailleurs = meilleur(laRequete);
    if (ailleurs) return { rang: ailleurs === 3 ? 4 : 5, terme: requete };

    let retenu: Classement = { rang: HORS_RESULTAT, terme: requete };
    for (const { terme, dans } of lesTermes) {
      const n = dans(nom);
      if (n === 3) return { rang: 6, terme };
      const r = meilleur(dans);
      const rang = r === 3 ? 7 : n === 2 ? 8 : r === 2 ? 9 : HORS_RESULTAT;
      if (rang < retenu.rang) retenu = { rang, terme };
    }
    return retenu;
  };
}

/** Le rang d'une seule ligne ; pour une liste, préparer un `classeur`. */
export const rang = (champs: ReadonlyArray<string | null | undefined>, requete: string, termes: readonly string[]): number =>
  classeur(requete, termes)(champs).rang;
