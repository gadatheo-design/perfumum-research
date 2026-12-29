/**
 * Lot X1, parcours 2 : le jeu local privé (`JEU_LOCAL_PRIVE=/chemin/formes.json`), des formes que Ted
 * essaie sans les publier. Lu une fois, au démarrage, gardé en mémoire ; jamais écrit en base. Sans la
 * variable, rien ne change.
 *
 * Format « perfumum-formes/1 » : une liste d'objets (ou { format, formes: [liste] }). Tout champ est rendu
 * tel qu'écrit ; une ligne sans graphie est laissée de côté et comptée. Un fichier absent ou illisible se
 * dit au journal, sans une ligne de son contenu, et le site sert quand même.
 *
 * Le jeu ne se charge que sur un site d'essai : en lecture seule ET derrière la porte d'accès
 * (`marquesManquantes`, ./lectureSeule.ts). Sinon il est « ignoré » : le fichier n'est pas ouvert.
 */
import { readFileSync } from "node:fs";
import { FORMAT_DES_FORMES, contient, ecrituresDe, direLesEcritures, type FormePrivee } from "../../shared/formes";
import { marquesManquantes } from "./lectureSeule";

export interface JeuLocal {
  etat: "sans variable" | "ignoré" | "lu" | "absent" | "illisible";
  formes: FormePrivee[];
  /** Ce que le journal dit : jamais une ligne du fichier. */
  message: string | null;
}

const texte = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : typeof v === "number" ? String(v) : null);
const objet = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function lireForme(v: unknown): FormePrivee | null {
  const o = objet(v);
  const graphie = texte(o?.graphie);
  if (!o || graphie === null) return null;
  const [t, s, c] = [objet(o.traduction), objet(o.source), objet(o.cible)];
  const ecriture = texte(o.ecriture);
  const id = Number(c?.id);
  return {
    graphie,
    ecriture: ecriture ?? direLesEcritures(ecrituresDe(graphie)),
    detectee: ecriture === null,
    langue: texte(o.langue),
    translitteration: texte(o.translitteration),
    sens: texte(o.sens),
    traduction: t && { texte: texte(t.texte), auteur: texte(t.auteur), statut: texte(t.statut) },
    source: s && { type: texte(s.type), reference: texte(s.reference), lieu: texte(s.lieu), periode: texte(s.periode) },
    cible: texte(c?.type) && Number.isSafeInteger(id) && id > 0 ? { type: String(c!.type), id } : null,
    statut: texte(o.statut),
  };
}

export function lireJeuLocal(chemin: string | undefined): JeuLocal {
  if (!chemin?.trim()) return { etat: "sans variable", formes: [], message: null };
  const manquantes = marquesManquantes();
  if (manquantes.length) return { etat: "ignoré", formes: [], message: `jeu local privé : ignoré, le fichier n'est pas ouvert ; il manque ${manquantes.join(" et ")} ; le site sert sans lui` };
  let brut: string;
  try {
    brut = readFileSync(chemin, "utf8");
  } catch {
    return { etat: "absent", formes: [], message: "jeu local privé : le fichier de JEU_LOCAL_PRIVE est absent ou ne peut pas être ouvert ; le site sert sans lui" };
  }
  const illisible = (raison: string): JeuLocal => ({ etat: "illisible", formes: [], message: `jeu local privé : ${raison} ; le site sert sans lui` });
  let lu: unknown;
  try {
    lu = JSON.parse(brut.replace(/^\uFEFF/, ""));
  } catch {
    // Le message de JSON.parse cite le fichier : il ne va pas au journal.
    return illisible("le fichier n'est pas du JSON");
  }
  const enveloppe = objet(lu);
  if (enveloppe && enveloppe.format !== FORMAT_DES_FORMES) return illisible(`le format attendu est « ${FORMAT_DES_FORMES} »`);
  const liste = enveloppe ? enveloppe.formes : lu;
  if (!Array.isArray(liste)) return illisible("une liste d'objets est attendue");
  const formes = liste.map(lireForme).filter((f): f is FormePrivee => f !== null);
  const laissees = liste.length - formes.length;
  return { etat: "lu", formes, message: `jeu local privé (non publié) : ${formes.length} forme(s) lue(s)${laissees ? `, ${laissees} ligne(s) sans graphie laissée(s) de côté` : ""}` };
}

let garde: JeuLocal | null = null;
/** Le jeu du processus, lu à la première demande (le démarrage). */
export const jeuLocal = (): JeuLocal => (garde ??= lireJeuLocal(process.env.JEU_LOCAL_PRIVE));
/** Pour les tests : la variable est relue à la prochaine demande. */
export const oublierLeJeuLocal = (): void => void (garde = null);

export const avecJeuLocal = (): boolean => jeuLocal().etat === "lu";
/** undefined sans jeu lu : la réponse est alors celle d'avant. */
export const formesPriveesDe = (type: string, id: number): FormePrivee[] | undefined => (avecJeuLocal() ? jeuLocal().formes.filter(f => f.cible?.type === type && f.cible.id === id) : undefined);
export const formesPriveesQuiPortent = (q: string): FormePrivee[] | undefined => (avecJeuLocal() ? jeuLocal().formes.filter(f => contient(f.graphie, q)) : undefined);
