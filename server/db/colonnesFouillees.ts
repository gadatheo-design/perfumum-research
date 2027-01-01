/**
 * Lot S2 : les colonnes que fouillent les deux recherches générales, gardées en mémoire, déjà sans casse
 * ni accents. La base les donne une fois par minute au plus, à la première saisie qui les demande ; entre
 * deux lectures, une frappe ne lui demande rien. Une fiche modifiée se cherche donc sous son nouveau nom
 * une minute plus tard au plus.
 *
 * Les plantes masquées sont dans la mémoire, avec leur liste : c'est la recherche qui les retire, selon
 * le lecteur.
 */
import type { RowDataPacket } from "mysql2/promise";
import { lireTexte, trouve, type Classement, type Texte } from "../../shared/comparerLesMots";
import type { RaisonDuResultat } from "../../shared/raisonDuResultat";
import { TYPES_FOUILLES, type NomDeType, type TypeFouille } from "./champsDeRecherche";
import { withMysqlConnection } from "./mysqlPool";
import { plantesMasquees } from "./plantesMasquees";

export const DUREE_DE_LA_MEMOIRE = 60_000;

/** Garde ce que `lire` rend pendant `duree` ; deux demandes simultanées partagent la lecture, un échec n'est pas gardé. */
export function garderEnMemoire<T>(lire: () => Promise<T>, duree: number, maintenant: () => number = () => Date.now()): { lire: () => Promise<T>; oublier: () => void } {
  let garde: { valeur: Promise<T>; lueLe: number } | null = null;
  return {
    lire() {
      if (garde && maintenant() - garde.lueLe < duree) return garde.valeur;
      const ici = { valeur: lire(), lueLe: maintenant() };
      garde = ici;
      ici.valeur.catch(() => {
        if (garde === ici) garde = null;
      });
      return ici.valeur;
    },
    oublier() {
      garde = null;
    },
  };
}

export interface LigneFouillee {
  id: number;
  nom: string | null;
  /** Les champs tels que la base les écrit, par colonne ; une liste n'y est pas. */
  valeurs: Record<string, string | null>;
  /** Dans l'ordre des champs du type. */
  textes: Texte[];
  /** Les éléments des champs qui sont des listes, par rang du champ. */
  listes: Record<number, string[]>;
}

/** Un signe qui n'est ni une lettre ni une espace : aucun mot cherché ne passe d'un synonyme au suivant. */
const ENTRE_DEUX_NOMS = "\u0000";

/** mysql2 rend une colonne JSON décodée ; un texte qui n'est pas une liste est un seul nom. */
function enListe(brut: unknown): string[] {
  let valeur = brut;
  if (typeof brut === "string") {
    try {
      valeur = JSON.parse(brut);
    } catch {
      valeur = [brut];
    }
  }
  return (Array.isArray(valeur) ? valeur : [valeur]).filter((x): x is string => typeof x === "string" && x.trim() !== "");
}

async function lireUnType({ table, champs }: TypeFouille): Promise<LigneFouillee[]> {
  const lignes = await withMysqlConnection(async conn => {
    const [l] = await conn.query<RowDataPacket[]>(`SELECT id, ${champs.map(c => c.colonne).join(", ")} FROM ${table}`);
    return l;
  });
  return lignes.map(l => {
    const ligne: LigneFouillee = { id: Number(l.id), nom: l[champs[0].colonne] ?? null, valeurs: {}, textes: [], listes: {} };
    for (const [i, { colonne, liste }] of champs.entries()) {
      if (liste) {
        ligne.listes[i] = enListe(l[colonne]);
        ligne.textes.push(lireTexte(ligne.listes[i].join(ENTRE_DEUX_NOMS)));
      } else {
        ligne.valeurs[colonne] = l[colonne] === null || l[colonne] === undefined ? null : String(l[colonne]);
        ligne.textes.push(lireTexte(ligne.valeurs[colonne]));
      }
    }
    return ligne;
  });
}

const memoire = garderEnMemoire(async () => {
  const [molecules, plants, recettes, masquees] = await Promise.all([lireUnType(TYPES_FOUILLES.molecules), lireUnType(TYPES_FOUILLES.plants), lireUnType(TYPES_FOUILLES.recettes), plantesMasquees()]);
  return { molecules, plants, recettes, masquees };
}, DUREE_DE_LA_MEMOIRE);

export const lireLesColonnes = memoire.lire;
/** Pour les tests, qui écrivent dans la base puis cherchent. */
export const oublierLesColonnes = memoire.oublier;

/** Pourquoi cette ligne est un résultat ; null quand son nom porte la saisie. */
export function raisonDeLaLigne(type: NomDeType, ligne: LigneFouillee, classement: Classement): RaisonDuResultat | null {
  const raison = raisonDuClassement(TYPES_FOUILLES[type].champs.map(c => c.libelle), classement);
  const synonyme = raison && ligne.listes[classement.champ]?.reduce<{ nom?: string; n: number }>((m, nom) => {
    const n = m.n === 3 ? 0 : trouve(nom, classement.terme);
    return n > m.n ? { nom, n } : m;
  }, { n: 0 }).nom;
  return raison && synonyme ? { ...raison, synonyme } : raison;
}

/** La même, pour un type dont aucun champ n'est une liste. */
export function raisonDuClassement(libelles: readonly string[], { rang, terme, champ }: Classement): RaisonDuResultat | null {
  if (rang <= 3) return null;
  return { champ: libelles[champ], ...(rang > 5 ? { terme } : {}) };
}
