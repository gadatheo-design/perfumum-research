/**
 * Lot N4a, 1.4 : des noms aux identifiants. Une seule règle, pour les interactions, les
 * transformations et les pyrolyses :
 *
 * 1. un nom désigne une molécule s'il est son nom exact, la casse ignorée (et les espaces de tête et
 *    de fin) ; si plusieurs fiches portent ce nom, il est ambigu ;
 * 2. sinon, il la désigne s'il est un synonyme PubChem (molecules.pubchem_synonyms) porté par une
 *    seule fiche ; porté par plusieurs : ambigu ;
 * 3. sinon, il ne désigne rien (absent).
 *
 * Un nom ambigu ou absent n'est jamais relié : il est listé.
 */

/** Forme comparée d'un nom : Unicode composé, espaces réduits, casse ignorée. */
export function cleDeNom(nom) {
  return String(nom ?? "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Les synonymes d'une fiche : la colonne JSON (tableau) arrive décodée, ou en texte. */
export function synonymesDe(valeur) {
  if (valeur === null || valeur === undefined) return [];
  let v = valeur;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  return Array.isArray(v) ? v.filter(x => typeof x === "string" && x.trim() !== "") : [];
}

/**
 * L'index des noms : `molecules` est une liste de { id, name, pubchem_synonyms }. Rend
 * `designer(nom)` → { id, par: "nom" | "synonyme" } ou { id: null, motif: "ambigu" | "absent",
 * candidats: [ids] }.
 */
export function indexDesNoms(molecules) {
  const parNom = new Map();
  const parSynonyme = new Map();
  const ajouter = (m, cle, id) => {
    if (!cle) return;
    if (!m.has(cle)) m.set(cle, new Set());
    m.get(cle).add(id);
  };
  for (const mol of molecules) {
    const id = Number(mol.id);
    ajouter(parNom, cleDeNom(mol.name), id);
    for (const s of synonymesDe(mol.pubchem_synonyms)) ajouter(parSynonyme, cleDeNom(s), id);
  }
  const designer = nom => {
    const cle = cleDeNom(nom);
    if (!cle) return { id: null, motif: "absent", candidats: [] };
    const exacts = parNom.get(cle);
    if (exacts?.size === 1) return { id: [...exacts][0], par: "nom" };
    if (exacts?.size > 1) return { id: null, motif: "ambigu", candidats: [...exacts].sort((a, b) => a - b) };
    const syn = parSynonyme.get(cle);
    if (syn?.size === 1) return { id: [...syn][0], par: "synonyme" };
    if (syn?.size > 1) return { id: null, motif: "ambigu", candidats: [...syn].sort((a, b) => a - b) };
    return { id: null, motif: "absent", candidats: [] };
  };
  return { designer };
}

/** Lit toutes les molécules (id, nom, synonymes) et rend l'index. */
export async function lireIndexDesNoms(conn) {
  const [rows] = await conn.query("SELECT id, name, pubchem_synonyms FROM molecules");
  return indexDesNoms(rows);
}
