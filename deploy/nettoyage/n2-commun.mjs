/**
 * Lot N2 : ce que partagent les scripts n2-*.mjs.
 *
 * - les décisions de Ted, rangées telles quelles dans deploy/nettoyage/n2/
 *   (fichiers séparés par des tabulations, une ligne d'en-tête) ;
 * - les clés E01 à E18 des fiches d'espèce créées par le lot (E19 à E155 au
 *   lot N3, à partir de E156 au lot N4f : deux ou trois chiffres), lues dans nettoyage_cles ;
 * - la trace des fusions (table fusions) ;
 * - les annexes (lot N3) : n2-creations et n2-rattachements lisent celle du lot
 *   N2 (deploy/nettoyage/n2/) par défaut, celle du lot N3 avec --annexe=n3, celle du lot N4f
 *   avec --annexe=n4f.
 */
import { readFileSync } from "node:fs";
import { ORIGINE_N2 } from "./fusionner.mjs";
import { lireVerifies } from "./n3-qid-verifier.mjs";

export const DOSSIER = new URL("./n2/", import.meta.url);
export const CLE_E = /^E\d{2,3}$/;
export const ORIGINE_N3 = "nettoyage-N3";
export const ORIGINE_N4F = "nettoyage-N4f";

/** Lit un fichier de l'annexe : une ligne par décision, champs nommés par l'en-tête. */
export function lireTsv(nom, dossier = DOSSIER) {
  const texte = readFileSync(new URL(nom, dossier), "utf8").replace(/\r/g, "");
  const [tete, ...corps] = texte.split("\n").filter(l => l.trim() !== "");
  const entetes = tete.split("\t");
  return corps.map(l => {
    const champs = l.split("\t");
    return Object.fromEntries(entetes.map((e, i) => [e, (champs[i] ?? "").trim()]));
  });
}

/** Options d'un script n2 : --liste (défaut), --appliquer, --json, --famille=…, --annexe=n2|n3|n4f */
export function lireOptionsN2(argv, permises = []) {
  const options = { appliquer: false, json: false, famille: null, annexe: "n2", inconnues: [] };
  for (const a of argv) {
    if (a === "--liste") continue;
    else if (a === "--appliquer") options.appliquer = true;
    else if (a === "--json") options.json = true;
    else if (a.startsWith("--famille=") && permises.includes("--famille")) options.famille = a.slice("--famille=".length);
    else if (a.startsWith("--annexe=") && permises.includes("--annexe") && ANNEXES[a.slice("--annexe=".length)]) options.annexe = a.slice("--annexe=".length);
    else options.inconnues.push(a);
  }
  return options;
}

/**
 * Les annexes que lisent n2-creations et n2-rattachements : leur dossier, leurs fichiers,
 * l'origine écrite dans plante_rattachements, la note des fiches d'espèce créées. Le lot N3
 * n'a ni suppressions ni homonymes listés ; ses créations lisent le QID vérifié
 * (n3-qid-verifies.tsv, n3-qid-verifier.mjs).
 *
 * Lot N4f : aucune matière à rattacher. Chaque note dit d'où vient le nom (`noteDe(ligne)`), et
 * un QID déjà porté par une autre fiche n'est pas écrit (`qidUnique`, la règle du lot N3b) : au
 * lot N3, l'autre fiche était la matière rattachée, que n3-qid vidait ensuite.
 */
export const ANNEXES = {
  n2: {
    nom: "n2",
    lot: "N2",
    dossier: DOSSIER,
    origine: ORIGINE_N2,
    creations: "n2-creations.tsv",
    rattachements: "n2-plantes-rattachements.tsv",
    suppressions: "n2-suppressions.tsv",
    homonymes: "n2-homonymes-attendus.tsv",
    qidVerifies: null,
    note: "Fiche d'espèce créée par le nettoyage (lot N2, 15.12.2026) pour rattacher ses matières premières et ses variétés.",
  },
  n3: {
    nom: "n3",
    lot: "N3",
    dossier: new URL("./n3/", import.meta.url),
    origine: ORIGINE_N3,
    creations: "n3-creations.tsv",
    rattachements: "n3-rattachements.tsv",
    suppressions: null,
    homonymes: null,
    qidVerifies: "n3-qid-verifies.tsv",
    note: "Fiche d'espèce créée par le nettoyage (lot N3, 17.12.2026)",
  },
  n4f: {
    nom: "n4f",
    lot: "N4f",
    dossier: new URL("./n4f/", import.meta.url),
    origine: ORIGINE_N4F,
    creations: "n4f-creations.tsv",
    rattachements: "n4f-rattachements.tsv",
    suppressions: null,
    homonymes: null,
    qidVerifies: "n4f-qid-verifies.tsv",
    qidUnique: true,
    note: "Fiche d'espèce créée par le nettoyage (lot N4f, 27.12.2026).",
    noteDe: l => `${ANNEXES.n4f.note}\nNom écrit par la source : « ${l["nom écrit par la source"]} » (${sourcesDe(l)}).\nFamille d'après : ${l["famille d'après"]}.`,
  },
};

/** Les sources d'une ligne de création : chaque article avec son DOI et son lieu (« ; » entre deux). */
function sourcesDe(l) {
  const [articles, dois, lieux] = ["source (article)", "source (DOI)", "lieu dans la source"].map(c => l[c].split(" ; "));
  if (articles.length !== dois.length || lieux.length !== dois.length) throw new Error(`${l["clé"]} : autant d'articles, de DOI et de lieux attendus`);
  return dois.map((doi, i) => `${articles[i]}, DOI ${doi}, ${lieux[i]}`).join(" ; ");
}

/** La commande qui crée la fiche d'une clé E : E01 à E18 au lot N2, jusqu'à E155 au lot N3, puis N4f. */
export function commandeDeCreation(cle) {
  const n = Number(cle.slice(1));
  return `n2-creations${n > 155 ? " --annexe=n4f" : n > 18 ? " --annexe=n3" : ""}`;
}

/** L'annexe nommée, avec `lire(fichier)` (un fichier absent de l'annexe : aucune ligne). */
export function annexe(nom = "n2") {
  const a = ANNEXES[nom];
  if (!a) throw new Error(`annexe « ${nom} » inconnue (${Object.keys(ANNEXES).join(", ")})`);
  return {
    ...a,
    lire: fichier => (fichier ? lireTsv(fichier, a.dossier) : []),
    /** Les QID vérifiés de l'annexe : clé → { qid (vide hors « ok »), verdict } ; null sans fichier prévu. */
    qid: () => {
      if (!a.qidVerifies) return null;
      try {
        return lireVerifies(a.dossier, a.qidVerifies);
      } catch (e) {
        throw new Error(`${a.qidVerifies} illisible (${e.message}) : lancer d'abord node deploy/nettoyage/n3-qid-verifier.mjs --annexe=${a.nom} --ecrire`);
      }
    },
  };
}

/** La fiche qu'une clé E désigne (nettoyage_cles), ou null. */
export async function ficheDeCle(conn, cle) {
  const [[l]] = await conn.query("SELECT table_nom, ligne_id FROM nettoyage_cles WHERE cle = ?", [cle]);
  return l ? { table: l.table_nom, id: Number(l.ligne_id) } : null;
}

/**
 * Lit une valeur de l'annexe qui désigne une fiche : un identifiant, ou une
 * clé E. Rend { id, cle, motif } (id null et motif si introuvable).
 */
export async function resoudre(conn, valeur, table = "plants") {
  const v = String(valeur ?? "").trim();
  if (!v) return { id: null, cle: null, motif: null };
  if (CLE_E.test(v)) {
    const f = await ficheDeCle(conn, v);
    if (!f) return { id: null, cle: v, motif: `clé ${v} absente de nettoyage_cles : lancer d'abord ${commandeDeCreation(v)}` };
    if (f.table !== table) return { id: null, cle: v, motif: `clé ${v} : fiche de ${f.table}, pas de ${table}` };
    return { id: f.id, cle: v, motif: null };
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) return { id: null, cle: null, motif: `« ${v} » n'est ni un identifiant ni une clé E` };
  return { id: n, cle: null, motif: null };
}

/** La fiche qui a absorbé `id` (table fusions), ou null. */
export async function absorbeePar(conn, table, id) {
  const [[f]] = await conn.query("SELECT garde_id FROM fusions WHERE table_nom = ? AND absorbe_id = ? ORDER BY id DESC LIMIT 1", [table, id]);
  return f ? Number(f.garde_id) : null;
}

/** Suit les fusions jusqu'à la fiche qui reste (au plus 20 sauts). */
export async function suivreFusions(conn, table, id) {
  let courant = Number(id);
  for (let i = 0; i < 20; i++) {
    const g = await absorbeePar(conn, table, courant);
    if (g === null || g === courant) return courant;
    courant = g;
  }
  return courant;
}

export async function existe(conn, table, id) {
  const [[l]] = await conn.query(`SELECT 1 AS un FROM \`${table}\` WHERE id = ?`, [id]);
  return !!l;
}
