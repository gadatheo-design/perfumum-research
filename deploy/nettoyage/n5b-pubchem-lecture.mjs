/**
 * Lot N5b-1 : lire PubChem pour des molécules douteuses. Ce script ne fait que lire.
 *
 *   node deploy/nettoyage/n5b-pubchem-lecture.mjs --famille=identites
 *   node deploy/nettoyage/n5b-pubchem-lecture.mjs --famille=noms-qid
 *
 * Il lit la base (des SELECT sur molecules, la connexion est fermée avant la première demande à
 * PubChem) et PUG REST (pubchem.ncbi.nlm.nih.gov), puis il imprime. Aucune option --appliquer :
 * les corrections viendront d'une annexe de décisions, après lecture de cette sortie.
 *
 * La sortie se colle telle quelle : une ligne d'en-tête, une ligne par fiche, des champs séparés
 * par des tabulations ; puis le compte des avis, la durée, et en dernier combien de fiches ont été
 * lues et combien sont restées sans réponse. Ni couleur ni barre de progression : chaque ligne
 * paraît quand sa fiche est lue.
 *
 * --famille=identites : les molécules de n5b/n5b-identites.tsv, dans son ordre (les absentes de la
 * base viennent en dernier). Trois lectures par fiche :
 *   a. par son identifiant (pubchem_cid) : titre, formule brute, InChIKey, masse monoisotopique ;
 *   b. par son numéro CAS, cherché comme un nom : les identifiants rendus (trois au plus), et pour le
 *      premier son titre, sa formule, son InChIKey ;
 *   c. par son nom anglais (name_en) s'il existe, sinon par son nom : de même.
 * Puis un avis : « formule » (le CAS rend l'identifiant de la fiche, et la formule de PubChem n'est
 * pas chemicalFormula), « identifiant » (le CAS rend un autre identifiant, dont la formule est
 * chemicalFormula), « conforme » (identifiant, CAS et formule s'accordent), « à regarder » (tout le
 * reste, avec la raison en clair), « sans réponse ». Les notes disent ce qui ne change pas l'avis : la
 * colonne formula, l'InChIKey, ce que rend le nom.
 *
 * --famille=noms-qid : les molécules dont le nom est un identifiant Wikidata (^Q[0-9]+$), lues par
 * leur InChIKey : l'identifiant, le titre, le nom IUPAC, et l'accord avec le pubchem_cid de la fiche.
 *
 * PubChem (documentation de PUG REST et « Dynamic Request Throttling ») : cinq demandes par seconde au
 * plus, donc une toutes les 200 ms ; plus lentement quand l'en-tête X-Throttling-Control passe au
 * jaune (400 ms) ou au rouge (1 s). Une reprise après un échec (réseau, délai de 30 s, HTTP 429 ou
 * 5xx, corps vide ou illisible), après 2 s. 404 : aucun résultat. 400 : demande refusée. Si PubChem
 * refuse l'adresse (« On the blacklist », ou un statut Black de l'usage), la lecture s'arrête :
 * insister prolonge le blocage. Les fiches non lues comptent « sans réponse » ; code de sortie 3.
 * Un nom qui porte une barre oblique part par POST, dans le corps de la demande.
 *
 * Ses tests rejouent server/test-support/n5b/reponses.json (tools/enregistrer-reponses-n5b.ts).
 */
import { readFileSync } from "node:fs";
import { lancer, nb, ouvrir } from "./commun.mjs";
import { comparerFormules, elementsDeLaFormule } from "./formule-chimique.mjs";

export const FAMILLES = ["identites", "noms-qid"];
export const PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/";
export const NOM_QID = /^Q[0-9]+$/;
export const PROPRIETES = {
  cid: "Title,MolecularFormula,InChIKey,MonoisotopicMass",
  nom: "Title,MolecularFormula,InChIKey",
  inchikey: "Title,IUPACName",
};
const DOSSIER = new URL("./n5b/", import.meta.url);
const AGENT = "PERFUMUM-Research/1.0 (deploy/nettoyage/n5b-pubchem-lecture.mjs) Node.js/fetch";
const PAS_PAR_COULEUR = { Green: 200, Yellow: 400, Red: 1000, Black: 2000 };
const vide = v => v === null || v === undefined || String(v).trim() === "";

// ─── L'annexe et la base ────────────────────────────────────────────────────

/** n5b/n5b-identites.tsv → [{ molecule, motif }], dans son ordre. */
export function lireLAnnexe() {
  const texte = readFileSync(new URL("n5b-identites.tsv", DOSSIER), "utf8").replace(/\r/g, "");
  const [tete, ...corps] = texte.split("\n").filter(l => l.trim() !== "");
  if (tete !== "molecule\tmotif") throw new Error(`n5b-identites.tsv : en-tête inattendu (« ${tete} »)`);
  return corps.map(l => {
    const [m, motif = ""] = l.split("\t");
    if (!/^\d+$/.test(m.trim())) throw new Error(`n5b-identites.tsv : « ${m} » n'est pas un identifiant`);
    return { molecule: Number(m), motif: motif.trim() };
  });
}

/** Les fiches de l'annexe présentes dans la base, dans son ordre, avec leur motif ; les absentes à part. */
export async function chargerIdentites(conn, annexe = lireLAnnexe()) {
  const ids = annexe.map(l => Number(l.molecule));
  if (!ids.length) return { fiches: [], absentes: [] };
  const [rangs] = await conn.query(
    `SELECT id, name, name_en, chemicalFormula, formula, pubchem_cid, cas_number, inchi_key
       FROM molecules WHERE id IN (${ids.map(() => "?").join(", ")})`,
    ids
  );
  const parId = new Map(rangs.map(r => [Number(r.id), r]));
  return {
    fiches: annexe.filter(l => parId.has(Number(l.molecule))).map(l => ({ ...parId.get(Number(l.molecule)), id: Number(l.molecule), motif: l.motif })),
    absentes: annexe.filter(l => !parId.has(Number(l.molecule))).map(l => ({ id: Number(l.molecule), motif: l.motif })),
  };
}

/** Les molécules dont le nom est un identifiant Wikidata. `entre` : pour les tests. */
export async function chargerNomsQid(conn, { entre = null } = {}) {
  const [rangs] = await conn.query(
    `SELECT id, name, inchi_key, pubchem_cid FROM molecules
      WHERE name REGEXP '^Q[0-9]+$'${entre ? " AND id BETWEEN ? AND ?" : ""} ORDER BY id`,
    entre ?? []
  );
  // La même règle, relue ici : une collation sans casse laisserait passer « q123 ».
  return rangs.filter(r => NOM_QID.test(String(r.name)));
}

// ─── PubChem ────────────────────────────────────────────────────────────────

export class BlocageDePubchem extends Error {}

/** L'en-tête X-Throttling-Control → la pire couleur, et si l'adresse est bloquée. */
export function lireLaLimitation(entete) {
  if (!entete) return { pire: null, bloque: false, message: "" };
  const rang = { Green: 0, Yellow: 1, Red: 2, Black: 3 };
  const couleur = c => c[0].toUpperCase() + c.slice(1).toLowerCase();
  const statuts = [...entete.matchAll(/(Request Count|Request Time|Service) status:\s*(Green|Yellow|Red|Black)/gi)].map(m => ({ quoi: m[1].toLowerCase(), couleur: couleur(m[2]) }));
  const message = /Message:\s*(.*)$/i.exec(entete)?.[1]?.trim() ?? "";
  const pire = statuts.reduce((p, s) => (p === null || rang[s.couleur] > rang[p] ? s.couleur : p), null);
  const bloque = /blacklist/i.test(message) || statuts.some(s => s.quoi !== "service" && s.couleur === "Black");
  return { pire, bloque, message: message || (bloque ? "statut Black" : "") };
}

function interpreter(statut, texte) {
  let json = null;
  try {
    json = texte ? JSON.parse(texte) : null;
  } catch {
    json = null;
  }
  const faute = json?.Fault ? `${json.Fault.Code ?? "?"} : ${json.Fault.Message ?? ""}`.trim() : "";
  if (statut === 404) return { etat: "aucun" };
  if (statut === 200) {
    if (!json) return { etat: "échec", message: texte ? "réponse illisible" : "réponse vide" };
    const lignes = json.PropertyTable?.Properties;
    if (!Array.isArray(lignes)) return { etat: "échec", message: "réponse sans table de propriétés" };
    return lignes.length ? { etat: "lu", lignes } : { etat: "aucun" };
  }
  if (statut === 429 || statut >= 500) return { etat: "échec", message: `HTTP ${statut}${faute ? ` (${faute})` : ""}` };
  return { etat: "refusé", message: faute || `HTTP ${statut}` };
}

/**
 * Un client de PUG REST : `parCid`, `parNom`, `parInchikey` rendent { etat: "lu", lignes } |
 * { etat: "aucun" } | { etat: "refusé", message } | { etat: "sans réponse", message }, ou lèvent
 * BlocageDePubchem. `fetch`, `attendre` et `maintenant` se remplacent dans les tests.
 */
export function creerPubchem({
  fetch = globalThis.fetch,
  attendre = ms => new Promise(r => setTimeout(r, ms)),
  maintenant = () => Date.now(),
  intervalle = 200,
  pauseReprise = 2000,
  delai = 30_000,
} = {}) {
  let prochaine = 0;
  let demandes = 0;

  async function envoyer(chemin, corps) {
    const t = maintenant();
    if (t < prochaine) await attendre(prochaine - t);
    const depart = maintenant();
    prochaine = depart + intervalle;
    demandes++;
    const entetes = { Accept: "application/json", "User-Agent": AGENT };
    const init =
      corps === undefined
        ? { headers: entetes, signal: AbortSignal.timeout(delai) }
        : { method: "POST", headers: { ...entetes, "Content-Type": "application/x-www-form-urlencoded" }, body: corps, signal: AbortSignal.timeout(delai) };
    const r = await fetch(`${PUBCHEM}${chemin}`, init);
    const limitation = lireLaLimitation(r.headers.get("x-throttling-control"));
    prochaine = depart + Math.max(intervalle, PAS_PAR_COULEUR[limitation.pire] ?? intervalle);
    if (limitation.bloque) throw new BlocageDePubchem(limitation.message);
    return interpreter(r.status, await r.text());
  }

  async function demander(chemin, corps) {
    let raison = "";
    for (let essai = 1; essai <= 2; essai++) {
      if (essai === 2) await attendre(pauseReprise);
      try {
        const r = await envoyer(chemin, corps);
        if (r.etat !== "échec") return r;
        raison = r.message;
      } catch (e) {
        if (e instanceof BlocageDePubchem) throw e;
        raison = e?.name === "TimeoutError" ? `pas de réponse en ${delai / 1000} s` : `réseau : ${e?.message ?? e}`;
      }
    }
    return { etat: "sans réponse", message: raison };
  }

  return {
    parCid: cid => demander(`compound/cid/${Number(cid)}/property/${PROPRIETES.cid}/JSON`),
    parNom: texte =>
      String(texte).includes("/")
        ? demander(`compound/name/property/${PROPRIETES.nom}/JSON`, new URLSearchParams({ name: texte }).toString())
        : demander(`compound/name/${encodeURIComponent(texte)}/property/${PROPRIETES.nom}/JSON`),
    parInchikey: cle => demander(`compound/inchikey/${encodeURIComponent(cle)}/property/${PROPRIETES.inchikey}/JSON`),
    get demandes() {
      return demandes;
    },
  };
}

// ─── Cellules et lignes ─────────────────────────────────────────────────────

const propre = v => String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();
const enLigne = (colonnes, l) => colonnes.map(c => propre(l[c])).join("\t");

/** Ce qu'une lecture qui n'a rien rendu met dans sa première cellule. */
function etatEnClair(lecture) {
  if (lecture.etat === "aucun") return "aucun résultat";
  if (lecture.etat === "refusé") return `refusé : ${lecture.message}`;
  if (lecture.etat === "sans réponse") return "sans réponse";
  return "";
}

const premier = lecture => (lecture?.etat === "lu" ? lecture.lignes[0] : null);
const cidsDe = lecture => (lecture?.etat === "lu" ? [...new Set(lecture.lignes.map(l => Number(l.CID)))] : []);
const listeDeCids = cids => (cids.length > 3 ? `${cids.slice(0, 3).join(", ")} (+${cids.length - 3})` : cids.join(", "));

function cellulesDuCid(a) {
  if (!a) return { cid_titre: "sans identifiant" };
  const p = premier(a);
  if (!p) return { cid_titre: etatEnClair(a) };
  return { cid_titre: p.Title, cid_formule: p.MolecularFormula, cid_inchikey: p.InChIKey, cid_masse: p.MonoisotopicMass };
}

function cellulesDUnNom(prefixe, lecture, absent) {
  if (!lecture) return { [`${prefixe}_cids`]: absent };
  const p = premier(lecture);
  if (!p) return { [`${prefixe}_cids`]: etatEnClair(lecture) };
  return {
    [`${prefixe}_cids`]: listeDeCids(cidsDe(lecture)),
    [`${prefixe}_titre`]: p.Title,
    [`${prefixe}_formule`]: p.MolecularFormula,
    [`${prefixe}_inchikey`]: p.InChIKey,
  };
}

const demandes = n => `${nb(n)} demande${n > 1 ? "s" : ""} à PubChem`;

function duree(ms) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

// ─── identites ──────────────────────────────────────────────────────────────

export const COLONNES_IDENTITES = [
  "molecule", "name", "chemicalFormula", "formula", "pubchem_cid", "cas_number", "inchi_key", "motif",
  "cid_titre", "cid_formule", "cid_inchikey", "cid_masse",
  "cas_cids", "cas_titre", "cas_formule", "cas_inchikey",
  "nom_cherche", "nom_cids", "nom_titre", "nom_formule", "nom_inchikey",
  "avis", "raison", "notes",
];
export const AVIS = ["conforme", "formule", "identifiant", "à regarder", "sans réponse"];

/** Ce qui ne change pas l'avis, mais aide à le lire. */
function notesDIdentite(f, { a, b, c }) {
  const notes = [];
  const cid = vide(f.pubchem_cid) ? null : Number(f.pubchem_cid);
  const casCid = cidsDe(b)[0] ?? null;
  const duCid = premier(a) ?? (cid !== null && casCid === cid ? premier(b) : null);
  if (!vide(f.formula) && comparerFormules(f.formula, f.chemicalFormula) !== "même") {
    notes.push(
      duCid && comparerFormules(f.formula, duCid.MolecularFormula) === "même"
        ? `la colonne formula porte la formule de PubChem (${propre(f.formula)})`
        : `la colonne formula (${propre(f.formula)}) n'est pas chemicalFormula`
    );
  }
  const cle = premier(a)?.InChIKey;
  if (!vide(f.inchi_key) && cle && cle !== String(f.inchi_key).trim()) notes.push(`l'InChIKey de la fiche n'est pas celle de son CID (PubChem : ${cle})`);
  if (cidsDe(b).length > 1) notes.push(`le CAS rend ${cidsDe(b).length} identifiants`);
  if (c?.etat === "aucun") notes.push("le nom est inconnu de PubChem");
  const nomCid = cidsDe(c)[0];
  if (nomCid !== undefined && nomCid !== cid) notes.push(nomCid === casCid ? `le nom rend le CID du CAS (${nomCid})` : `le nom rend un autre CID (${nomCid})`);
  return notes.join(" ; ");
}

/** L'avis sur une fiche, d'après ses trois lectures (a : l'identifiant, b : le CAS, c : le nom). */
export function avisDIdentite(f, { a, b, c }) {
  const notes = notesDIdentite(f, { a, b, c });
  const muettes = [["l'identifiant", a], ["le CAS", b], ["le nom", c]].filter(([, l]) => l?.etat === "sans réponse").map(([n]) => n);
  if (muettes.length) return { avis: "sans réponse", raison: `PubChem n'a pas répondu (lecture par ${muettes.join(", par ")})`, notes };
  if (!b) return { avis: "à regarder", raison: "sans numéro CAS", notes };
  if (b.etat === "aucun") return { avis: "à regarder", raison: "CAS inconnu de PubChem", notes };
  if (b.etat === "refusé") return { avis: "à regarder", raison: `PubChem refuse le CAS (${b.message})`, notes };

  const cids = cidsDe(b);
  const p = premier(b);
  const casCid = cids[0];
  const cid = vide(f.pubchem_cid) ? null : Number(f.pubchem_cid);
  const rend = `le CAS rend le CID ${casCid} « ${propre(p.Title) || "?"} »`;
  const verdict = comparerFormules(p.MolecularFormula, f.chemicalFormula);
  const illisible = vide(f.chemicalFormula)
    ? "chemicalFormula vide"
    : elementsDeLaFormule(f.chemicalFormula)
      ? `formule de PubChem illisible (${propre(p.MolecularFormula)})`
      : `chemicalFormula illisible (${propre(f.chemicalFormula)})`;

  if (cid !== null && casCid === cid) {
    if (verdict === "même") return { avis: "conforme", raison: "", notes };
    if (verdict === "illisible") return { avis: "à regarder", raison: illisible, notes };
    const charge = verdict === "charge" ? " (même composition, charge différente)" : "";
    return { avis: "formule", raison: `PubChem ${propre(p.MolecularFormula)} ; chemicalFormula ${propre(f.chemicalFormula)}${charge}`, notes };
  }
  if (cid !== null && cids.includes(cid)) {
    return { avis: "à regarder", raison: `le CAS rend ${cids.length} identifiants ; celui de la fiche vient en position ${cids.indexOf(cid) + 1}`, notes };
  }
  const devant = cid === null ? "la fiche n'a pas d'identifiant PubChem ; " : a?.etat === "aucun" ? "l'identifiant de la fiche est inconnu de PubChem ; " : "";
  if (verdict === "même") return { avis: "identifiant", raison: `${devant}${rend}`, notes };
  if (verdict === "illisible") return { avis: "à regarder", raison: `${devant}${rend} ; ${illisible}`, notes };
  return {
    avis: "à regarder",
    raison: `${devant}${rend}, de formule ${propre(p.MolecularFormula)}, pas chemicalFormula (${propre(f.chemicalFormula) || "vide"})`,
    notes,
  };
}

/** Le CAS à chercher : le champ tel quel, sauf s'il porte plusieurs numéros (le premier, avec une note). */
export function casALire(texte) {
  if (vide(texte)) return { cas: null, note: "" };
  const t = String(texte).trim();
  const trouves = t.match(/\b\d{2,7}-\d{2}-\d\b/g) ?? [];
  return trouves.length > 1 ? { cas: trouves[0], note: `la fiche porte ${trouves.length} numéros CAS ; le premier est lu` } : { cas: t, note: "" };
}

async function lireUneIdentite(f, pubchem) {
  const cid = vide(f.pubchem_cid) ? null : Number(f.pubchem_cid);
  const { cas, note: noteCas } = casALire(f.cas_number);
  const nomCherche = vide(f.name_en) ? propre(f.name) : propre(f.name_en);
  const a = cid === null ? null : await pubchem.parCid(cid);
  const b = cas === null ? null : await pubchem.parNom(cas);
  const c = nomCherche ? await pubchem.parNom(nomCherche) : null;
  const avis = avisDIdentite(f, { a, b, c });
  if (noteCas) avis.notes = [noteCas, avis.notes].filter(Boolean).join(" ; ");
  return {
    molecule: String(f.id),
    name: f.name,
    chemicalFormula: f.chemicalFormula,
    formula: f.formula,
    pubchem_cid: cid ?? "",
    cas_number: f.cas_number,
    inchi_key: f.inchi_key,
    motif: f.motif,
    ...cellulesDuCid(a),
    ...cellulesDUnNom("cas", b, "sans CAS"),
    nom_cherche: nomCherche,
    ...cellulesDUnNom("nom", c, "sans nom"),
    ...avis,
  };
}

/** Lit chaque fiche, imprime sa ligne, puis les absentes, le résumé et la dernière ligne. */
export async function lireIdentites(fiches, absentes = [], { pubchem, ecrire = l => console.log(l), maintenant = () => Date.now() } = {}) {
  const debut = maintenant();
  const demandesAvant = pubchem.demandes;
  const avis = Object.fromEntries(AVIS.map(a => [a, 0]));
  const lignes = [];
  let bloque = null;
  ecrire(COLONNES_IDENTITES.join("\t"));
  for (const f of fiches) {
    let l;
    try {
      l = await lireUneIdentite(f, pubchem);
    } catch (e) {
      if (!(e instanceof BlocageDePubchem)) throw e;
      bloque = e.message;
      break;
    }
    lignes.push(l);
    avis[l.avis]++;
    ecrire(enLigne(COLONNES_IDENTITES, l));
  }
  const manquantes = absentes.map(x => (typeof x === "object" ? x : { id: x, motif: "" }));
  for (const x of manquantes) ecrire(enLigne(COLONNES_IDENTITES, { molecule: String(x.id), motif: x.motif, avis: "absente de la base" }));
  const nonLues = fiches.length - lignes.length;
  const sansReponse = avis["sans réponse"] + nonLues;
  const lues = lignes.length - avis["sans réponse"];
  ecrire("");
  const sansCas = fiches.filter(f => vide(f.cas_number)).length;
  const sansCid = fiches.filter(f => vide(f.pubchem_cid)).length;
  ecrire(`Base : ${nb(fiches.length)} fiches présentes, dont ${nb(sansCas)} sans numéro CAS et ${nb(sansCid)} sans identifiant PubChem.`);
  ecrire(`Avis : ${AVIS.map(a => `${a} ${nb(avis[a])}`).join(", ")}.`);
  if (bloque) ecrire(`PubChem refuse cette adresse (« ${bloque} ») : lecture arrêtée. Fiches non lues : ${nb(nonLues)}, comptées sans réponse. Relancer plus tard.`);
  ecrire(`Durée : ${duree(maintenant() - debut)} ; ${demandes(pubchem.demandes - demandesAvant)}.`);
  ecrire(`Fiches : ${nb(fiches.length + manquantes.length)} ; lues ${nb(lues)} ; sans réponse ${nb(sansReponse)} ; absentes de la base ${nb(manquantes.length)}.`);
  return { lignes, avis, lues, sansReponse, absentes: manquantes, bloque };
}

// ─── noms-qid ───────────────────────────────────────────────────────────────

export const COLONNES_NOMS_QID = ["molecule", "name", "inchi_key", "pubchem_cid", "lu_cids", "lu_titre", "lu_iupac", "accord"];
export const ACCORDS = ["même CID", "autre CID", "fiche sans CID", "InChIKey inconnue de PubChem", "refusée par PubChem", "sans InChIKey", "sans réponse"];

async function lireUnNomQid(f, pubchem) {
  const cid = vide(f.pubchem_cid) ? null : Number(f.pubchem_cid);
  const base = { molecule: String(f.id), name: f.name, inchi_key: f.inchi_key, pubchem_cid: cid ?? "" };
  if (vide(f.inchi_key)) return { ...base, lu_cids: "sans InChIKey", accord: "sans InChIKey" };
  const r = await pubchem.parInchikey(String(f.inchi_key).trim());
  const p = premier(r);
  if (!p) {
    const accord = r.etat === "aucun" ? "InChIKey inconnue de PubChem" : r.etat === "refusé" ? "refusée par PubChem" : "sans réponse";
    return { ...base, lu_cids: etatEnClair(r), accord };
  }
  const lu = Number(p.CID);
  return {
    ...base,
    lu_cids: listeDeCids(cidsDe(r)),
    lu_titre: p.Title,
    lu_iupac: p.IUPACName,
    accord: cid === null ? "fiche sans CID" : cid === lu ? "même CID" : "autre CID",
  };
}

export async function lireNomsQid(fiches, { pubchem, ecrire = l => console.log(l), maintenant = () => Date.now() } = {}) {
  const debut = maintenant();
  const demandesAvant = pubchem.demandes;
  const accords = Object.fromEntries(ACCORDS.map(a => [a, 0]));
  const lignes = [];
  let bloque = null;
  ecrire(COLONNES_NOMS_QID.join("\t"));
  for (const f of fiches) {
    let l;
    try {
      l = await lireUnNomQid(f, pubchem);
    } catch (e) {
      if (!(e instanceof BlocageDePubchem)) throw e;
      bloque = e.message;
      break;
    }
    lignes.push(l);
    accords[l.accord]++;
    ecrire(enLigne(COLONNES_NOMS_QID, l));
  }
  const nonLues = fiches.length - lignes.length;
  const sansReponse = accords["sans réponse"] + nonLues;
  const lues = lignes.length - accords["sans réponse"];
  ecrire("");
  ecrire(`Base : ${nb(fiches.length)} noms, dont ${nb(fiches.filter(f => !vide(f.inchi_key)).length)} avec une InChIKey.`);
  ecrire(`Accord : ${ACCORDS.map(a => `${a} ${nb(accords[a])}`).join(", ")}.`);
  if (bloque) ecrire(`PubChem refuse cette adresse (« ${bloque} ») : lecture arrêtée. Fiches non lues : ${nb(nonLues)}, comptées sans réponse. Relancer plus tard.`);
  ecrire(`Durée : ${duree(maintenant() - debut)} ; ${demandes(pubchem.demandes - demandesAvant)}.`);
  ecrire(`Fiches : ${nb(fiches.length)} ; lues ${nb(lues)} ; sans réponse ${nb(sansReponse)}.`);
  return { lignes, accords, lues, sansReponse, bloque };
}

// ─── Ensemble ───────────────────────────────────────────────────────────────

/** Lit la base, puis PubChem. `annexe` et `entre` : pour les tests. */
export async function executer(conn, { famille, annexe, entre, pubchem = creerPubchem(), ecrire, maintenant } = {}) {
  if (famille === "identites") {
    const { fiches, absentes } = await chargerIdentites(conn, annexe ?? lireLAnnexe());
    return lireIdentites(fiches, absentes, { pubchem, ecrire, maintenant });
  }
  if (famille === "noms-qid") return lireNomsQid(await chargerNomsQid(conn, { entre }), { pubchem, ecrire, maintenant });
  throw new Error(`famille inconnue : ${famille}`);
}

async function main() {
  let famille = null;
  const inconnues = [];
  for (const a of process.argv.slice(2)) {
    const m = /^--famille=(.*)$/.exec(a);
    if (m) famille = m[1];
    else if (a !== "--liste") inconnues.push(a);
  }
  if (inconnues.includes("--appliquer")) {
    console.error("Ce script ne fait que lire : il n'a pas d'option --appliquer.");
    return 2;
  }
  if (inconnues.length) {
    console.error(`Options inconnues : ${inconnues.join(" ")}. Seule --famille=… est admise.`);
    return 2;
  }
  if (!FAMILLES.includes(famille)) {
    console.error(`Une famille : ${FAMILLES.map(f => `--famille=${f}`).join(" ou ")}.`);
    return 2;
  }
  const conn = await ouvrir();
  let charge;
  try {
    charge = famille === "identites" ? await chargerIdentites(conn) : { fiches: await chargerNomsQid(conn) };
  } finally {
    await conn.end();
  }
  const pubchem = creerPubchem();
  const r =
    famille === "identites"
      ? await lireIdentites(charge.fiches, charge.absentes, { pubchem })
      : await lireNomsQid(charge.fiches, { pubchem });
  return r.bloque ? 3 : 0;
}

lancer(import.meta.url, main);
