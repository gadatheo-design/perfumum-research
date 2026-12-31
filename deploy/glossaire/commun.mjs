/**
 * Lot V1 : ce que partagent les scripts du vocabulaire, sans base ni réseau.
 *
 * - le fichier des décisions (v1-decisions.tsv, jamais dans le dépôt, qui est public) : une ligne par terme
 *   des trois glossaires. Les colonnes `propose_…` sont du code, les autres sont à Ted. Une colonne de plus,
 *   facultative, `categorie_voulue`, range le concept sous un thème (lot D2a) ;
 * - `lireDecisions` : ce que le fichier demande, ou la liste de toutes ses fautes. Une seule faute, et
 *   rien n'est rendu : une hiérarchie à moitié écrite se corrige plus mal qu'un fichier refusé.
 *
 * Dans une cellule à plusieurs valeurs, le séparateur est « | ». Un libellé est en français ; sinon il
 * porte sa langue (« Enfleurage@en »), ou « @? » quand elle n'est pas renseignée.
 */
import { createHash } from "node:crypto";

export const GLOSSAIRES = ["glossary", "glossary_terms", "perfumum_glossary"];
/** Le seul des trois que le site affiche : ses termes demandent tous une décision, et gardés sont publiés. */
export const GLOSSAIRE_AFFICHE = "glossary";

export const COLONNES = [
  "origine", "terme", "categorie", "doubles", "debut_definition", "empreinte",
  "propose_decision", "propose_cle",
  "decision", "cle", "terme_prefere", "synonymes", "caches", "definition", "note", "plus_large", "associes", "statut", "remplace_par",
];

/** Le début des adresses des quatre vocabulaires d'Odeuropa retenus (commit aa586b1). */
export const VOCABULAIRES_ODEUROPA = Object.fromEntries(
  ["olfactory-objects", "fragrant-spaces", "olfactory-gestures", "noses"].map(v => [v, `http://data.odeuropa.eu/vocabulary/${v}/`])
);
export const COLONNES_ODEUROPA = ["cle", "terme", "uri", "forme_commune", "regle", "propose_type", "avertissement", "decision", "type"];
export const TYPES_D_ALIGNEMENT = ["alignement_exact", "alignement_proche", "alignement_plus_large"];

const CLE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LANGUE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const STATUTS = ["brouillon", "publié", "retiré"];

// ─── Le fichier ──────────────────────────────────────────────────────────────
const cellule = v => String(v ?? "").replace(/\s+/g, " ").trim();

export const ecrireTsv = (lignes, colonnes) => [colonnes, ...lignes.map(l => colonnes.map(c => cellule(l[c])))].map(l => l.join("\t")).join("\n") + "\n";

export function lireTsv(texte, colonnes = COLONNES) {
  const [entete, ...lignes] = texte.replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim()).map(l => l.split("\t"));
  const noms = (entete ?? []).map(cellule);
  const manque = colonnes.filter(c => !noms.includes(c));
  if (manque.length) throw new Error(`Colonnes absentes du fichier : ${manque.join(", ")}`);
  // Un tableur met entre guillemets une cellule qui en contient, et double les siens.
  const nue = v => cellule(/^".*"$/.test(v ?? "") ? v.slice(1, -1).replace(/""/g, '"') : v).normalize("NFC");
  return lignes.map(l => Object.fromEntries(noms.map((n, i) => [n, nue(l[i])])));
}

export const empreinte = (terme, definition, categorie) => createHash("sha1").update(JSON.stringify([terme, definition ?? null, categorie ?? null])).digest("hex");

const sansAccents = t => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae");
export const cleDe = terme => sansAccents(terme).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100).replace(/-+$/, "");

// ─── La liste ────────────────────────────────────────────────────────────────
/** Une ligne par terme : doublons probables (même terme, casse et accents à part), propositions, et rien de décidé. */
export function proposer(termes) {
  const groupes = Map.groupBy(termes, t => cleDe(t.terme));
  return termes.map(t => {
    const groupe = groupes.get(cleDe(t.terme));
    return {
      ...Object.fromEntries(COLONNES.map(c => [c, ""])),
      origine: t.origine,
      terme: cellule(t.terme),
      categorie: cellule(t.categorie),
      doubles: groupe.filter(g => g !== t).map(g => g.origine).join(" | "),
      debut_definition: cellule(t.definition).slice(0, 200),
      empreinte: t.empreinte,
      propose_decision: groupe[0] === t ? "garder" : "réunir",
      propose_cle: cleDe(t.terme),
    };
  });
}

// ─── Les décisions ───────────────────────────────────────────────────────────
const plusieurs = v => (v ?? "").split("|").map(cellule).filter(Boolean);

function libelle(texte, genre, source, fautes) {
  const m = /^(.*\S)\s*@(\?|[A-Za-z][A-Za-z0-9-]*)$/.exec(texte);
  const langue = m ? (m[2] === "?" ? null : m[2]) : "fr";
  if (langue && !LANGUE.test(langue)) fautes.push(`${source} : langue « ${langue} » inconnue (« ${texte} »)`);
  return { forme: m ? m[1] : texte, langue, genre, source };
}

/** Une boucle dans « de → vers[] », ou null : les clés, dans l'ordre. */
function boucle(larges) {
  const finis = new Set();
  const suivre = (cle, chemin) => {
    if (chemin.includes(cle)) return [...chemin.slice(chemin.indexOf(cle)), cle];
    if (finis.has(cle)) return null;
    for (const large of larges.get(cle) ?? []) {
      const b = suivre(large, [...chemin, cle]);
      if (b) return b;
    }
    finis.add(cle);
    return null;
  };
  for (const cle of larges.keys()) {
    const b = suivre(cle, []);
    if (b) return b;
  }
  return null;
}

function tousLesLarges(cle, larges) {
  const vus = new Set();
  const aVoir = [...(larges.get(cle) ?? [])];
  while (aVoir.length) {
    const c = aVoir.pop();
    if (vus.has(c)) continue;
    vus.add(c);
    aVoir.push(...(larges.get(c) ?? []));
  }
  return vus;
}

/**
 * Ce que le fichier demande.
 *
 * @param lignes  les lignes de `lireTsv`
 * @param etat    ce que porte la base : `lignes` (origine → { terme, definition, categorie, empreinte }),
 *                `concepts` ([{ cle }]), `liens` ([{ de, type, vers }], par clé),
 *                `rattachements` (origine → clé déjà donnée)
 */
export function lireDecisions(lignes, { lignes: enBase, concepts: existants = [], liens: liensEnBase = [], rattachements = new Map() }) {
  const erreurs = [];
  const sansDecision = [];
  const ecartes = [];
  const gardes = new Map();
  const reunis = [];
  const vues = new Set();

  for (const l of lignes) {
    const ref = l.origine;
    if (vues.has(ref)) erreurs.push(`${ref} : deux lignes dans le fichier`);
    vues.add(ref);
    const source = enBase.get(ref);
    if (!source) {
      erreurs.push(`${ref} (« ${l.terme} ») : cette ligne n'est plus dans la base`);
      continue;
    }
    if (!l.decision) {
      if (ref.startsWith(`${GLOSSAIRE_AFFICHE}:`)) erreurs.push(`${ref} (« ${l.terme} ») : sans décision, alors que le site l'affiche`);
      else sansDecision.push(ref);
      continue;
    }
    if (source.empreinte !== l.empreinte) erreurs.push(`${ref} (« ${l.terme} ») : la ligne a changé dans la base depuis la liste ; refaire la liste`);
    if (l.decision === "écarter") {
      if (rattachements.has(ref)) erreurs.push(`${ref} : déjà dans le vocabulaire (clé « ${rattachements.get(ref)} », permanente) ; pour l'enlever, « garder » avec le statut « retiré »`);
      ecartes.push(ref);
      continue;
    }
    if (l.decision !== "garder" && l.decision !== "réunir") {
      erreurs.push(`${ref} : décision inconnue « ${l.decision} » (garder, réunir, écarter)`);
      continue;
    }
    if (!CLE.test(l.cle ?? "") || l.cle.length > 100) {
      erreurs.push(`${ref} : clé « ${l.cle ?? ""} » mal écrite (minuscules sans accent, chiffres, tirets)`);
      continue;
    }
    const deja = rattachements.get(ref);
    if (deja && deja !== l.cle) erreurs.push(`${ref} : sa clé est « ${deja} » ; une clé est permanente, elle ne devient pas « ${l.cle} »`);
    if (l.decision === "réunir") reunis.push(l);
    else if (gardes.has(l.cle)) erreurs.push(`${ref} : la clé « ${l.cle} » est gardée deux fois (aussi ${gardes.get(l.cle).origine}) ; l'une des deux est à réunir`);
    else gardes.set(l.cle, l);
  }
  for (const [ref, source] of enBase) {
    if (ref.startsWith(`${GLOSSAIRE_AFFICHE}:`) && !vues.has(ref)) erreurs.push(`${ref} (« ${source.terme} ») : absent du fichier ; refaire la liste`);
  }
  for (const l of reunis) if (!gardes.has(l.cle)) erreurs.push(`${l.origine} : à réunir avec « ${l.cle} », que le fichier ne garde pas`);

  const connues = new Set([...existants.map(c => c.cle), ...gardes.keys()]);
  const associes = new Set();
  const concepts = [...gardes.values()].map(l => {
    const avec = reunis.filter(r => r.cle === l.cle);
    const toutes = [l, ...avec];

    const libelles = [];
    const ajouter = lib => {
      const pareil = libelles.find(x => x.forme === lib.forme && x.langue === lib.langue);
      if (!pareil) libelles.push(lib);
      return pareil;
    };
    const preferes = plusieurs(l.terme_prefere || l.terme);
    for (const t of preferes) ajouter(libelle(t, "préféré", l.origine, erreurs));
    for (const m of toutes) {
      for (const [colonne, genre] of [["synonymes", "synonyme"], ["caches", "caché"]]) {
        for (const t of plusieurs(m[colonne])) {
          const lib = libelle(t, genre, m.origine, erreurs);
          const pareil = ajouter(lib);
          if (pareil && pareil.genre !== genre) erreurs.push(`« ${l.cle} » : « ${lib.forme} » est à la fois ${pareil.genre} et ${genre}`);
        }
      }
      // Le nom d'un terme réuni n'est pas perdu : sans autre mention, il devient un synonyme.
      if (m !== l) ajouter(libelle(m.terme, "synonyme", m.origine, erreurs));
    }
    // Un terme gardé sous un autre nom reste trouvable sous celui du glossaire.
    if (l.terme_prefere) ajouter(libelle(l.terme, "synonyme", l.origine, erreurs));
    for (const [langue, n] of Map.groupBy(libelles.filter(x => x.genre === "préféré"), x => x.langue)) {
      if (n.length > 1) erreurs.push(`« ${l.cle} » : deux termes préférés pour la langue ${langue ?? "non renseignée"} (${n.map(x => x.forme).join(", ")})`);
    }

    const definitions = toutes.filter(m => enBase.get(m.origine).definition);
    // « oui » : la définition de cette ligne ; « non » : pas elle. Un texte : celle que Ted a réécrite.
    const choisies = toutes.filter(m => m.definition && m.definition !== "non");
    for (const m of choisies) if (m.definition !== "oui" && !m.definition.includes(" ")) erreurs.push(`${m.origine} : colonne definition « ${m.definition} » : écrire « oui », « non », ou la définition réécrite`);
    const reecrite = choisies[0] && choisies[0].definition !== "oui" ? choisies[0].definition : null;
    const definition = choisies[0] ?? definitions[0];
    if (choisies.length > 1) erreurs.push(`« ${l.cle} » : plusieurs définitions choisies`);
    else if (!choisies.length && new Set(definitions.map(m => enBase.get(m.origine).definition)).size > 1) {
      erreurs.push(`« ${l.cle} » : deux définitions différentes (${definitions.map(m => m.origine).join(", ")}) ; écrire « oui » dans la colonne definition de celle à garder, ou une définition réécrite`);
    }
    if ((l.categorie_voulue ?? "").length > 100) erreurs.push(`${l.origine} : categorie_voulue de plus de 100 signes`);
    if (l.statut && !STATUTS.includes(l.statut)) erreurs.push(`${l.origine} : statut « ${l.statut} » inconnu (${STATUTS.join(", ")})`);
    const visees = { plus_large: [], associes: [] };
    for (const colonne of ["plus_large", "associes"]) {
      for (const m of toutes) visees[colonne].push(...plusieurs(m[colonne]));
      visees[colonne] = [...new Set(visees[colonne])];
    }
    for (const cle of [...visees.plus_large, ...visees.associes, ...(l.remplace_par ? [l.remplace_par] : [])]) {
      if (!connues.has(cle)) erreurs.push(`« ${l.cle} » : la clé « ${cle} » n'existe ni dans le fichier ni dans la base`);
    }
    // SKOS : « associé » vaut dans les deux sens ; il se garde une fois, de la première clé à la seconde.
    for (const cle of visees.associes) associes.add([l.cle, cle].sort().join(" "));
    return {
      cle: l.cle,
      definition: reecrite ?? (definition ? enBase.get(definition.origine).definition ?? null : null),
      definitionSource: definition && !reecrite ? definition.origine : null,
      note: l.note || null,
      // Lot D2a : le thème décidé par Ted ; sinon, la catégorie de la ligne gardée.
      categorie: l.categorie_voulue || enBase.get(l.origine).categorie || null,
      statut: l.statut || (toutes.some(m => m.origine.startsWith(`${GLOSSAIRE_AFFICHE}:`)) ? "publié" : "brouillon"),
      remplacePar: l.remplace_par || null,
      libelles,
      liens: visees.plus_large.map(cible => ({ type: "plus_large", cible })),
      origines: toutes.map(m => ({ ref: m.origine, empreinte: m.empreinte })),
    };
  });

  // La hiérarchie entière : celle du fichier, et celle des concepts de la base qu'il ne redit pas.
  const larges = new Map(concepts.map(c => [c.cle, c.liens.map(x => x.cible)]));
  for (const x of liensEnBase) {
    if (gardes.has(x.de)) continue;
    if (x.type === "plus_large") larges.set(x.de, [...(larges.get(x.de) ?? []), x.vers]);
  }
  for (const x of liensEnBase) if (x.type === "associé" && !gardes.has(x.de) && !gardes.has(x.vers)) associes.add([x.de, x.vers].sort().join(" "));
  const b = boucle(larges);
  if (b) erreurs.push(`boucle de termes plus larges : ${b.join(" → ")}`);
  for (const paire of associes) {
    const [x, y] = paire.split(" ");
    if (x === y) erreurs.push(`« ${x} » : associé à lui-même`);
    else if (tousLesLarges(x, larges).has(y) || tousLesLarges(y, larges).has(x)) erreurs.push(`« ${x} » et « ${y} » : l'un est plus large que l'autre, ils ne peuvent pas être aussi associés`);
  }

  if (erreurs.length) return { erreurs, concepts: [], ecartes: [], sansDecision: [] };
  // Un « associé » se range chez le concept du fichier qui porte la première clé, sinon la seconde.
  for (const paire of associes) {
    const [x, y] = paire.split(" ");
    const chez = concepts.find(c => c.cle === x) ?? concepts.find(c => c.cle === y);
    if (chez) chez.liens.push({ type: "associé", cible: chez.cle === x ? y : x });
  }
  return { erreurs, concepts, ecartes, sansDecision };
}

// ─── Les propositions d'Odeuropa ─────────────────────────────────────────────
/** Les lignes décidées de v1-odeuropa.tsv : « oui » à poser, « non » à retirer s'il a été posé. */
export function lirePropositions(texte, cles) {
  const erreurs = [];
  const liens = [];
  const refus = [];
  let sansDecision = 0;
  const vues = new Set();
  for (const l of lireTsv(texte, COLONNES_ODEUROPA)) {
    const ici = `« ${l.cle} » et ${l.uri}`;
    if (!l.decision) {
      sansDecision++;
      continue;
    }
    if (vues.has(`${l.cle} ${l.uri}`)) erreurs.push(`${ici} : deux lignes décidées`);
    vues.add(`${l.cle} ${l.uri}`);
    const type = l.type || l.propose_type;
    if (l.decision !== "oui" && l.decision !== "non") erreurs.push(`${ici} : décision inconnue « ${l.decision} » (oui, non)`);
    if (!cles.has(l.cle)) erreurs.push(`${ici} : la clé « ${l.cle} » n'est pas dans le vocabulaire`);
    if (!Object.values(VOCABULAIRES_ODEUROPA).some(d => l.uri.startsWith(d) && /^\d+$/.test(l.uri.slice(d.length)))) erreurs.push(`${ici} : adresse hors des quatre vocabulaires retenus`);
    if (l.decision === "oui" && !TYPES_D_ALIGNEMENT.includes(type)) erreurs.push(`${ici} : type « ${type} » inconnu (${TYPES_D_ALIGNEMENT.join(", ")})`);
    if (l.decision === "oui") liens.push({ cle: l.cle, type, uri: l.uri });
    else refus.push({ cle: l.cle, uri: l.uri });
  }
  return erreurs.length ? { erreurs, liens: [], refus: [], sansDecision } : { erreurs, liens, refus, sansDecision };
}
