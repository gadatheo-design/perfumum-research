/**
 * Lot X1, parcours 2 : les noms d'un objet, et la recherche d'une graphie. Lecture seule, dans des
 * colonnes qui existent : plants.name, latin_name, synonyms ; raw_materials.name ; molecules.name, name_en,
 * pubchem_synonyms ; le sujet, l'objet et l'affirmation des énoncés publics (server/db/enoncesPublics.ts,
 * seule porte des énoncés, pour l'administration comme pour un visiteur).
 *
 * Le SQL présélectionne ; shared/formes.ts décide (`contient`). Une plante masquée n'est rendue à
 * personne par la recherche, comme dans exploration.fichesAComparer. Parcours 3 : toutes les lignes qui portent la
 * graphie sont lues, rangées (`ranger`), puis coupées ; ce qu'est un mot vient de shared/comparerLesMots.ts. Rien
 * n'est gardé en mémoire d'une recherche à l'autre : une fiche masquée à l'instant ne sort plus. Aucun score.
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { chercherDansLesEnoncesPublics, formesDUnEnoncePublic, formesDesEnoncesPublics, ouRien } from "./enoncesPublics";
import { COLLATION_NATURELLE, motifContient } from "./ordreNaturel";
import { motsQuiPortent } from "./motsDesFiches";
import { etHorsPlantesMasqueesTexte } from "./plantesMasquees";
import { formesPriveesQuiPortent } from "../_core/jeuLocal";
import { porteUnDe } from "../../shared/comparerLesMots";
import type { ListeDuGroupe } from "../../shared/dessin/spec";
import { COLONNES_DES_FORMES, RESULTATS_PAR_GROUPE, REGLE_DE_L_ECRITURE, aDesLettresLatines, contient, ecrituresDe, formeDe, type ColonneDeForme, type Forme, type FormeTrouvee, type GroupeDeResultats, type ObjetNomme, type Recherche } from "../../shared/formes";
import { adresseDUnObjet, libelleDUnObjet } from "../../shared/objets";
import { comparerNaturel } from "../../shared/ordreNaturel";

type Ligne = Record<string, any>;
const lignes = async (conn: PoolConnection, sql: string, params: unknown[]): Promise<Ligne[]> => (await conn.query(sql, params))[0] as Ligne[];

/** Une colonne JSON censée porter une liste de noms ; tout le reste vaut une liste vide. */
export function listeDeNoms(v: unknown): string[] {
  let lu = v;
  if (typeof v === "string") {
    try {
      lu = JSON.parse(v);
    } catch {
      return [];
    }
  }
  return Array.isArray(lu) ? lu.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
}
const noms = (v: unknown): string[] => (typeof v === "string" && v.trim() !== "" ? [v] : []);

// ——— Le groupe « noms » ———

/** Formes rendues au plus pour un objet ; le total est toujours exact. */
export const FORMES_MAX = 1000;

const objetNomme = (type: string, id: number, nom: string): ObjetNomme => ({ type, id, nom, adresse: adresseDUnObjet(type, id) });

export async function formesDUnObjet(conn: PoolConnection, centre: { type: string; id: number; nom: string }): Promise<Forme[]> {
  const lui = objetNomme(centre.type, centre.id, centre.nom);
  const r: Forme[] = [];
  if (centre.type === "énoncé") return ouRien(() => formesDUnEnoncePublic(conn, centre.id), []);
  if (centre.type === "plante") {
    const [p] = await lignes(conn, "SELECT name, latin_name, synonyms FROM plants WHERE id = ?", [centre.id]);
    for (const [colonne, valeurs] of [["plants.name", noms(p?.name)], ["plants.latin_name", noms(p?.latin_name)], ["plants.synonyms", listeDeNoms(p?.synonyms)]] as const) for (const g of valeurs) r.push(formeDe(g, colonne, lui));
    for (const m of await lignes(conn, "SELECT id, name FROM raw_materials WHERE plant_id = ? ORDER BY id", [centre.id])) for (const g of noms(m.name)) r.push(formeDe(g, "raw_materials.name", objetNomme("matière", Number(m.id), g)));
  } else if (centre.type === "molécule") {
    const [m] = await lignes(conn, "SELECT name, name_en, pubchem_synonyms FROM molecules WHERE id = ?", [centre.id]);
    for (const [colonne, valeurs] of [["molecules.name", noms(m?.name)], ["molecules.name_en", noms(m?.name_en)], ["molecules.pubchem_synonyms", listeDeNoms(m?.pubchem_synonyms)]] as const) for (const g of valeurs) r.push(formeDe(g, colonne, lui));
  } else return [];
  return [...r, ...(await ouRien(() => formesDesEnoncesPublics(conn, centre.type as "plante" | "molécule", lui), []))];
}

export const phraseDesFormes = (formes: Forme[]): ListeDuGroupe => ({
  total: formes.length,
  phrase: `${formes.length} forme${formes.length > 1 ? "s" : ""} relevée${formes.length > 1 ? "s" : ""}, telle${formes.length > 1 ? "s" : ""} que stockée${formes.length > 1 ? "s" : ""}${formes.length > FORMES_MAX ? ` ; les ${FORMES_MAX} premières sont rendues` : ""}`,
  elements: [],
});

// ——— Chercher une graphie ———

const TROUVEES_PAR_RESULTAT = 5;

/** Une colonne de texte, ou une liste JSON (`json`). */
interface Colonne {
  cle: ColonneDeForme;
  sql: string;
  champ: string;
  json?: true;
}
const PLANTE: Colonne[] = [
  { cle: "plants.name", sql: "p.name", champ: "name" },
  { cle: "plants.latin_name", sql: "p.latin_name", champ: "latin_name" },
  { cle: "plants.synonyms", sql: "CAST(p.synonyms AS CHAR)", champ: "synonyms", json: true },
];
const MOLECULE: Colonne[] = [
  { cle: "molecules.name", sql: "m.name", champ: "name" },
  { cle: "molecules.name_en", sql: "m.name_en", champ: "name_en" },
  { cle: "molecules.pubchem_synonyms", sql: "CAST(m.pubchem_synonyms AS CHAR)", champ: "pubchem_synonyms", json: true },
];
const PREPARATION: Colonne[] = [{ cle: "raw_materials.name", sql: "rm.name", champ: "name" }];

/** La condition d'une colonne : sans casse ni accents si la graphie a des lettres latines, à l'identique sinon. */
export function conditionDeRecherche(colonnes: ReadonlyArray<Pick<Colonne, "sql" | "json">>, q: string): { sql: string; params: string[] } {
  const collation = aDesLettresLatines(q) ? COLLATION_NATURELLE : "utf8mb4_bin";
  // Dans le texte d'une liste JSON, un guillemet ou une barre oblique inverse est échappé.
  const motif = (json?: true) => motifContient(json ? JSON.stringify(q).slice(1, -1) : q);
  return { sql: `(${colonnes.map(c => `${c.sql} COLLATE ${collation} LIKE ?`).join(" OR ")})`, params: colonnes.map(c => motif(c.json)) };
}

const trouvee = (cle: ColonneDeForme, graphie: string): FormeTrouvee => ({ colonne: cle, libelle: COLONNES_DES_FORMES[cle].libelle, graphie, ecritures: ecrituresDe(graphie), langue: COLONNES_DES_FORMES[cle].langue });

/** Les formes de cette ligne qui portent la graphie. */
const formesQuiPortent = (r: Ligne, colonnes: Colonne[], q: string): FormeTrouvee[] => colonnes.flatMap(c => (c.json ? listeDeNoms(r[c.champ]) : noms(r[c.champ])).filter(g => contient(g, q)).map(g => trouvee(c.cle, g)));

/** Un résultat lu, avant tout classement : toutes ses formes trouvées. */
interface Lu {
  objet: ObjetNomme;
  nature: string;
  trouvees: FormeTrouvee[];
}

/**
 * Ranger, puis couper (comme au lot L0). `porte` : cette forme porte la graphie comme mot ou comme début de mot ;
 * null quand la question ne se pose pas (aucune lettre latine). Un objet n'est que d'un côté. Dans chacun : ceux
 * que leur nom principal porte, puis l'alphabet, puis l'identifiant.
 */
export function ranger(cle: string, libelle: string, lus: Lu[], porte: ((graphie: string) => boolean) | null, principale: ColonneDeForme | null): { mots: GroupeDeResultats; longs: GroupeDeResultats } {
  const classes = lus.map(x => {
    const commeMot = x.trouvees.filter(t => !porte || porte(t.graphie));
    const retenues = commeMot.length ? commeMot : x.trouvees;
    // Les formes qui la portent comme mot d'abord : ce sont elles que l'écran montre.
    const trouvees = commeMot.length && commeMot.length < x.trouvees.length ? [...commeMot, ...x.trouvees.filter(t => !commeMot.includes(t))] : x.trouvees;
    return { ...x, trouvees, long: !commeMot.length, tete: retenues.some(t => t.colonne === principale) };
  });
  classes.sort((a, b) => Number(b.tete) - Number(a.tete) || comparerNaturel(a.objet.nom, b.objet.nom) || a.objet.id - b.objet.id);
  const groupe = (long: boolean): GroupeDeResultats => {
    const tous = classes.filter(x => x.long === long);
    return {
      cle,
      libelle,
      total: tous.length,
      resultats: tous.slice(0, RESULTATS_PAR_GROUPE).map(x => ({ ...x.objet, nature: x.nature, trouvees: x.trouvees.slice(0, TROUVEES_PAR_RESULTAT), autres: Math.max(0, x.trouvees.length - TROUVEES_PAR_RESULTAT) })),
    };
  };
  return { mots: groupe(false), longs: groupe(true) };
}

export async function chercherUneGraphie(q: string): Promise<Recherche> {
  return withMysqlConnection(conn => chercherUneGraphieAvec(conn, q));
}

export async function chercherUneGraphieAvec(conn: PoolConnection, recue: string): Promise<Recherche> {
  // Cherchée en NFC, rendue telle que reçue.
  const q = recue.normalize("NFC");
  const porte = aDesLettresLatines(q) ? porteUnDe([q]) : null;
  /** Toutes les lignes qui portent la graphie : aucune coupe avant le classement. */
  const lire = (table: string, alias: string, champs: string, colonnes: Colonne[], filtre = "") => {
    const c = conditionDeRecherche(colonnes, q);
    return lignes(conn, `SELECT ${alias}.id, ${champs} FROM ${table} ${alias} WHERE ${c.sql}${filtre}`, c.params);
  };
  const groupes: Array<ReturnType<typeof ranger>> = [];
  const mettre = (cle: string, libelle: string, lus: Lu[], principale: ColonneDeForme | null) => groupes.push(ranger(cle, libelle, lus.filter(x => x.trouvees.length > 0), porte, principale));

  const plantes = (await lire("plants", "p", "p.name, p.latin_name, p.synonyms, p.nature", PLANTE, await etHorsPlantesMasqueesTexte("p.id"))).map(r => ({
    r,
    lu: { objet: objetNomme("plante", Number(r.id), String(r.name)), nature: r.nature === "matière" ? "matière (fiche plante)" : r.nature ?? "plante, nature non précisée", trouvees: formesQuiPortent(r, PLANTE, q) },
  }));
  for (const [cle, libelle, est] of [
    ["matières", "Matières (fiches plante)", (n: string | null) => n === "matière"],
    ["taxons", "Taxons : espèces et variétés", (n: string | null) => n === "espèce" || n === "variété"],
    ["plantes", "Fiches plante de nature non précisée", (n: string | null) => n === null],
  ] as const)
    mettre(cle, libelle, plantes.filter(p => est(p.r.nature)).map(p => p.lu), "plants.name");
  const autres = async (cle: string, libelle: string, type: string, lues: Promise<Ligne[]>, colonnes: Colonne[]) =>
    mettre(cle, libelle, (await lues).map(r => ({ objet: objetNomme(type, Number(r.id), String(r.name)), nature: libelleDUnObjet(type), trouvees: formesQuiPortent(r, colonnes, q) })), colonnes[0].cle);
  await autres("préparations", "Préparations", "matière", lire("raw_materials", "rm", "rm.name", PREPARATION), PREPARATION);
  await autres("molécules", "Molécules", "molécule", lire("molecules", "m", "m.name, m.name_en, m.pubchem_synonyms", MOLECULE), MOLECULE);
  const enonces = await ouRien(() => chercherDansLesEnoncesPublics(conn, conditionDeRecherche([{ sql: "e.sujet" }, { sql: "e.objet" }, { sql: "e.assertion" }], q)), []);
  mettre("énoncés", "Énoncés publics", enonces.map(e => ({
    objet: objetNomme("énoncé", e.id, e.cle),
    nature: "énoncé",
    trouvees: ([["enonces.sujet", e.sujet], ["enonces.objet", e.objet], ["enonces.assertion", e.assertion]] as const).flatMap(([cle, t]) => noms(t).filter(g => contient(g, q)).map(g => trouvee(cle, g))),
  })), null);

  const somme = (l: GroupeDeResultats[]) => ({ total: l.reduce((t, g) => t + g.total, 0), groupes: l.filter(g => g.total > 0) });
  const mots = await motsQuiPortent(conn, q);
  const prives = formesPriveesQuiPortent(q);
  return {
    q: recue,
    ecritures: ecrituresDe(q),
    regle: REGLE_DE_L_ECRITURE,
    ...somme(groupes.map(g => g.mots)),
    dansUnMotPlusLong: somme(groupes.map(g => g.longs)),
    ...(mots ? { mots } : {}),
    ...(prives ? { jeuLocal: prives } : {}),
  };
}
