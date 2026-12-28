/**
 * Lot X1, parcours 2 : les noms d'un objet, et la recherche d'une graphie. Lecture seule, dans des
 * colonnes qui existent : plants.name, latin_name, synonyms ; raw_materials.name ; molecules.name, name_en,
 * pubchem_synonyms ; le sujet, l'objet et l'affirmation des énoncés publics (server/db/enoncesPublics.ts,
 * seule porte des énoncés, pour l'administration comme pour un visiteur).
 *
 * Le SQL présélectionne ; shared/formes.ts décide (`contient`). Une plante masquée n'est rendue à
 * personne par la recherche, comme dans exploration.fichesAComparer. Le tri met d'abord les objets que
 * leur nom principal porte, puis suit l'ordre alphabétique : aucun score, aucun voisin.
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { chercherDansLesEnoncesPublics, formesDUnEnoncePublic, formesDesEnoncesPublics, ouRien } from "./enoncesPublics";
import { COLLATION_NATURELLE, motifContient } from "./ordreNaturel";
import { etHorsPlantesMasqueesTexte } from "./plantesMasquees";
import { formesPriveesQuiPortent } from "../_core/jeuLocal";
import type { ListeDuGroupe } from "../../shared/dessin/spec";
import { COLONNES_DES_FORMES, RESULTATS_PAR_GROUPE, REGLE_DE_L_ECRITURE, aDesLettresLatines, contient, ecrituresDe, formeDe, type ColonneDeForme, type Forme, type FormeTrouvee, type GroupeDeResultats, type ObjetNomme, type Recherche, type ResultatDeRecherche } from "../../shared/formes";
import { adresseDUnObjet, libelleDUnObjet } from "../../shared/objets";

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

/** Lignes présélectionnées par groupe : au-delà, le groupe est dit plafonné. */
const LUES_PAR_GROUPE = 3 * RESULTATS_PAR_GROUPE;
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

const resultat = (o: ObjetNomme, nature: string, trouvees: FormeTrouvee[]): ResultatDeRecherche => ({ ...o, nature, trouvees: trouvees.slice(0, TROUVEES_PAR_RESULTAT), autres: Math.max(0, trouvees.length - TROUVEES_PAR_RESULTAT) });

const groupe = (cle: string, libelle: string, lues: number, resultats: ResultatDeRecherche[]): GroupeDeResultats => {
  const rendus = resultats.slice(0, RESULTATS_PAR_GROUPE);
  return { cle, libelle, total: rendus.length, plafonne: resultats.length > rendus.length || lues >= LUES_PAR_GROUPE, resultats: rendus };
};

export async function chercherUneGraphie(q: string): Promise<Recherche> {
  return withMysqlConnection(conn => chercherUneGraphieAvec(conn, q));
}

export async function chercherUneGraphieAvec(conn: PoolConnection, q: string): Promise<Recherche> {
  /** Le nom principal d'abord, puis l'alphabet ; le tri est refait en base sur la même présélection. */
  const lire = (table: string, alias: string, champs: string, colonnes: Colonne[], filtre = "") => {
    const c = conditionDeRecherche(colonnes, q);
    const tete = conditionDeRecherche([colonnes[0]], q);
    return lignes(
      conn,
      `SELECT ${alias}.id, ${champs} FROM ${table} ${alias} WHERE ${c.sql}${filtre} ORDER BY ${tete.sql} DESC, ${alias}.name COLLATE ${COLLATION_NATURELLE}, ${alias}.id LIMIT ${LUES_PAR_GROUPE}`,
      [...c.params, ...tete.params]
    );
  };
  const horsMasquees = await etHorsPlantesMasqueesTexte("p.id");
  const groupes: GroupeDeResultats[] = [];
  for (const [cle, libelle, nature] of [
    ["matières", "Matières (fiches plante)", "p.nature = 'matière'"],
    ["taxons", "Taxons : espèces et variétés", "p.nature IN ('espèce', 'variété')"],
    ["plantes", "Fiches plante de nature non précisée", "p.nature IS NULL"],
  ] as const) {
    const lues = await lire("plants", "p", "p.name, p.latin_name, p.synonyms, p.nature", PLANTE, ` AND ${nature}${horsMasquees}`);
    groupes.push(
      groupe(cle, libelle, lues.length, lues.flatMap(r => {
        const f = formesQuiPortent(r, PLANTE, q);
        return f.length ? [resultat(objetNomme("plante", Number(r.id), String(r.name)), r.nature === "matière" ? "matière (fiche plante)" : r.nature ?? "plante, nature non précisée", f)] : [];
      }))
    );
  }
  const preparations = await lire("raw_materials", "rm", "rm.name", PREPARATION);
  groupes.push(groupe("préparations", "Préparations", preparations.length, preparations.flatMap(r => {
    const f = formesQuiPortent(r, PREPARATION, q);
    return f.length ? [resultat(objetNomme("matière", Number(r.id), String(r.name)), libelleDUnObjet("matière"), f)] : [];
  })));
  const molecules = await lire("molecules", "m", "m.name, m.name_en, m.pubchem_synonyms", MOLECULE);
  groupes.push(groupe("molécules", "Molécules", molecules.length, molecules.flatMap(r => {
    const f = formesQuiPortent(r, MOLECULE, q);
    return f.length ? [resultat(objetNomme("molécule", Number(r.id), String(r.name)), "molécule", f)] : [];
  })));
  const enonces = await ouRien(() => chercherDansLesEnoncesPublics(conn, conditionDeRecherche([{ sql: "e.sujet" }, { sql: "e.objet" }, { sql: "e.assertion" }], q), LUES_PAR_GROUPE), []);
  groupes.push(groupe("énoncés", "Énoncés publics", enonces.length, enonces.flatMap(e => {
    const f = ([["enonces.sujet", e.sujet], ["enonces.objet", e.objet], ["enonces.assertion", e.assertion]] as const).flatMap(([cle, t]) => noms(t).filter(g => contient(g, q)).map(g => trouvee(cle, g)));
    return f.length ? [resultat(objetNomme("énoncé", e.id, e.cle), "énoncé", f)] : [];
  })));
  const prives = formesPriveesQuiPortent(q);
  return {
    q,
    ecritures: ecrituresDe(q),
    regle: REGLE_DE_L_ECRITURE,
    total: groupes.reduce((t, g) => t + g.total, 0),
    auMoins: groupes.some(g => g.plafonne),
    groupes: groupes.filter(g => g.total > 0),
    ...(prives ? { jeuLocal: prives } : {}),
  };
}
