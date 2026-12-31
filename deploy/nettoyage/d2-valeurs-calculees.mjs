#!/usr/bin/env node
/**
 * Lot D2a : les volatilités, intensités et masses molaires que le bouton « Enrichir » a calculées.
 *
 *   node deploy/nettoyage/d2-valeurs-calculees.mjs [--liste|--appliquer] [--toutes] [--autres-masses]
 *                                                  [--json] [--entre=MIN-MAX]
 *
 * Le bouton (retiré au lot D2a) remplissait `molecules.volatility`, `intensity` et `molecularWeight`
 * d'après les lettres du nom et des mots du profil. Aucune source. Le lot N3d a vidé ses points
 * d'ébullition ; ce script s'occupe des trois autres colonnes.
 *
 * Une valeur est « calculée » si elle égale la formule pour un état connu de la fiche : ses nom, profil,
 * famille et point d'ébullition d'aujourd'hui, ou ceux d'une ligne d'archive_valeurs (le lot N3d a vidé
 * le point d'ébullition dont viennent des volatilités : sans l'archive, elles échapperaient).
 *
 *   - volatilité, intensité : calculée → vidée ; autre → gardée et listée (--toutes les vide aussi) ;
 *   - masse calculée : jugée sur la formule (chemicalFormula, sinon formula) et la masse exacte de
 *     PubChem (exact_mass), voir `jugerMasse` ; juste → rien, fausse → corrigée ou vidée ;
 *   - masse fausse que le calcul n'explique pas, formule confirmée par PubChem : listée
 *     (--autres-masses la corrige) ;
 *   - formule et masse exacte de deux molécules différentes : listées, jamais touchées.
 *
 * --liste (par défaut) n'écrit rien. --appliquer : une fiche à la fois, en transaction, la ligne entière
 * d'abord dans archive_valeurs (origine « administration-D2a »), puis un UPDATE conditionné aux valeurs
 * lues. Relancé, il ne trouve plus rien. --entre borne les identifiants (essai, tests).
 */
import { lancer, ouvrir } from "./commun.mjs";
import { massesDeLaFormule } from "./formule-chimique.mjs";
import { estimerPointEbullition, lireEntre, sommeDuNom } from "./n3-defauts.mjs";
import { ecrireChamps } from "./n3b-commun.mjs";

export const ORIGINE_D2A = "administration-D2a";
const PAGE = 500;
/** Une masse est juste à 1,5 au plus de la masse moyenne ou monoisotopique : la colonne est un entier. */
const ECART_JUSTE = 1.5;
/** Une formule est confirmée si sa masse monoisotopique est à 0,05 au plus de celle de PubChem. */
const ECART_CONFIRME = 0.05;

const absent = v => v === null || v === undefined;

// ─── Les formules du bouton ─────────────────────────────────────────────────
/** @param etat { nom, profil, famille, pe } : un point d'ébullition ou une famille absents étaient estimés. */
export function volatiliteCalculee({ nom, profil, pe }) {
  const p = Number(pe) || estimerPointEbullition(nom, profil).valeur;
  return Math.round(Math.max(20, Math.min(95, 100 - (p - 100) * 0.35)));
}

export function intensiteCalculee({ nom, profil, famille }) {
  const f = (famille || estimerPointEbullition(nom, profil).famille).toLowerCase();
  let i = 50;
  if (f.includes("aldéhyde") || f.includes("phénol")) i = 75;
  else if (f.includes("musc") || f.includes("ambre")) i = 85;
  else if (f.includes("monoterpène")) i = 55;
  else if (f.includes("sesquiterpène")) i = 65;
  return Math.max(30, Math.min(95, i + (sommeDuNom(nom) % 20) - 10));
}

export const masseCalculee = ({ nom, profil }) => estimerPointEbullition(nom, profil).masse;

// ─── Une masse, deux témoins ────────────────────────────────────────────────
export const VERDICTS = {
  juste: "justes",
  confirmee: "fausses, formule confirmée : masse moyenne de la formule",
  pubchem: "sans formule, avec une masse PubChem : cette masse",
  contredite: "fausses, formule contredite par PubChem : vidées, formule à revoir",
  "sans-pubchem": "fausses, sans masse PubChem : vidées",
  "sans-temoin": "ni formule ni PubChem : vidées",
};

/** { verdict, apres } : ce que valent la masse et sa correction (null : vider). */
export function jugerMasse({ masse, chemicalFormula, formula, exact_mass }) {
  const f = massesDeLaFormule(chemicalFormula) ?? massesDeLaFormule(formula);
  const exacte = Number(exact_mass) || null;
  const m = Number(masse);
  if (!f) {
    if (!exacte) return { verdict: "sans-temoin", apres: null };
    const apres = Math.round(exacte);
    return m === apres ? { verdict: "juste", apres: m } : { verdict: "pubchem", apres };
  }
  const confirmee = exacte !== null && Math.abs(f.monoisotopique - exacte) <= ECART_CONFIRME;
  if (Math.min(Math.abs(m - f.moyenne), Math.abs(m - f.monoisotopique)) <= ECART_JUSTE) return { verdict: "juste", apres: m, confirmee };
  if (confirmee) return { verdict: "confirmee", apres: Math.round(f.moyenne) };
  return { verdict: exacte === null ? "sans-pubchem" : "contredite", apres: null };
}

/** La formule et la masse exacte parlent-elles de deux molécules, la masse affichée suivant l'une ou l'autre ? */
export function desaccord({ masse, chemicalFormula, formula, exact_mass }) {
  const f = massesDeLaFormule(chemicalFormula) ?? massesDeLaFormule(formula);
  const exacte = Number(exact_mass) || null;
  if (!f || !exacte || absent(masse) || Math.abs(f.monoisotopique - exacte) <= ECART_CONFIRME) return false;
  return [f.moyenne, f.monoisotopique, exacte].some(x => Math.abs(Number(masse) - x) <= ECART_JUSTE);
}

// ─── La lecture ─────────────────────────────────────────────────────────────
/** Les états archivés des fiches d'une page : quatre champs, jamais la ligne entière. */
async function etatsArchives(conn, min, max) {
  const champs = ["name", "olfactiveProfile", "family", "boilingPoint"].map(c => `JSON_EXTRACT(valeurs, '$.${c}')`).join(", ");
  const [lignes] = await conn.query(
    `SELECT ligne_id, JSON_ARRAY(${champs}) AS e FROM archive_valeurs WHERE table_nom = 'molecules' AND ligne_id BETWEEN ? AND ?`,
    [min, max]
  );
  const parFiche = new Map();
  for (const l of lignes) {
    const [nom, profil, famille, pe] = typeof l.e === "string" ? JSON.parse(l.e) : l.e;
    if (absent(nom)) continue;
    const id = Number(l.ligne_id);
    if (!parFiche.has(id)) parFiche.set(id, []);
    parFiche.get(id).push({ nom, profil, famille, pe });
  }
  return parFiche;
}

export async function executer({ appliquer = false, toutes = false, autresMasses = false, entre = null, conn: donnee = null } = {}) {
  const conn = donnee ?? (await ouvrir());
  try {
    const compte = () => ({ calculees: 0, parArchive: 0, autres: 0, vides: 0 });
    const r = {
      entre, toutes, autresMasses, ecrit: appliquer, molecules: 0,
      volatilite: compte(), intensite: compte(),
      masses: Object.fromEntries(Object.keys(VERDICTS).map(v => [v, 0])),
      aEcrire: 0, ecrites: 0,
      listes: { volatilites: [], intensites: [], masses: [], autresMasses: [], desaccords: [] },
    };
    let dernier = entre ? entre[0] - 1 : 0;
    for (;;) {
      const [page] = await conn.query(
        `SELECT id, name, olfactiveProfile, family, boilingPoint, volatility, intensity, molecularWeight, chemicalFormula, formula, exact_mass
           FROM molecules WHERE id > ? AND id <= ? ORDER BY id LIMIT ${PAGE}`,
        [dernier, entre ? entre[1] : 2147483647]
      );
      if (!page.length) break;
      const archives = await etatsArchives(conn, page[0].id, page[page.length - 1].id);
      dernier = Number(page[page.length - 1].id);
      for (const l of page) {
        r.molecules++;
        const id = Number(l.id);
        const etats = [{ nom: l.name, profil: l.olfactiveProfile, famille: l.family, pe: l.boilingPoint }, ...(archives.get(id) ?? [])];
        const apres = {};
        const motifs = [];
        for (const [colonne, cle, liste, calcul] of [
          ["volatility", "volatilite", "volatilites", volatiliteCalculee],
          ["intensity", "intensite", "intensites", intensiteCalculee],
        ]) {
          const v = l[colonne];
          if (absent(v)) {
            r[cle].vides++;
            continue;
          }
          const rang = etats.findIndex(e => calcul(e) === Number(v));
          if (rang >= 0) {
            r[cle].calculees++;
            if (rang > 0) r[cle].parArchive++;
          } else {
            r[cle].autres++;
            r.listes[liste].push({ id, nom: l.name, valeur: Number(v) });
          }
          if (rang >= 0 || toutes) {
            apres[colonne] = null;
            motifs.push(`${colonne} ${rang >= 0 ? "calculée" : "sans source"}`);
          }
        }
        if (!absent(l.molecularWeight)) {
          const temoins = { masse: l.molecularWeight, chemicalFormula: l.chemicalFormula, formula: l.formula, exact_mass: l.exact_mass };
          const j = jugerMasse(temoins);
          const fiche = { id, nom: l.name, valeur: Number(l.molecularWeight), apres: j.apres, formule: l.chemicalFormula || l.formula || null, exacte: Number(l.exact_mass) || null };
          if (etats.some(e => masseCalculee(e) === Number(l.molecularWeight))) {
            r.masses[j.verdict]++;
            if (j.verdict !== "juste") {
              r.listes.masses.push({ ...fiche, verdict: j.verdict });
              apres.molecularWeight = j.apres;
              motifs.push(`masse calculée, ${j.verdict}`);
            }
          } else if (j.verdict === "confirmee") {
            r.listes.autresMasses.push(fiche);
            if (autresMasses) {
              apres.molecularWeight = j.apres;
              motifs.push("masse fausse, formule confirmée");
            }
          }
          if (desaccord(temoins)) r.listes.desaccords.push(fiche);
        }
        if (!motifs.length) continue;
        r.aEcrire++;
        if (!appliquer) continue;
        const avant = Object.fromEntries(Object.keys(apres).map(c => [c, l[c]]));
        await ecrireChamps(conn, "molecules", id, avant, apres, `D2a : ${motifs.join(", ")}`, ORIGINE_D2A);
        r.ecrites++;
        if (r.ecrites % 500 === 0) process.stderr.write(`${r.ecrites} fiches écrites…\n`);
      }
    }
    return r;
  } finally {
    if (!donnee) await conn.end();
  }
}

export function decrire(r) {
  const ligneMasse = f => `  ${f.id}\t${f.valeur} → ${f.apres ?? "(vide)"}\t${f.nom}\t(formule : ${f.formule ?? "—"} ; PubChem : ${f.exacte ?? "—"})`;
  const out = [`=== Valeurs calculées par « Enrichir » (lot D2a)${r.entre ? `, identifiants ${r.entre[0]} à ${r.entre[1]}` : ""} ===`, "", `Molécules : ${r.molecules}.`];
  for (const [titre, c] of [["Volatilité", r.volatilite], ["Intensité", r.intensite]]) {
    out.push(`${titre} : ${c.calculees} calculées (→ vidées), dont ${c.parArchive} reconnues par l'archive ; ${c.autres} autres (→ ${r.toutes ? "vidées, --toutes" : "gardées"}) ; ${c.vides} déjà vides.`);
  }
  const total = Object.values(r.masses).reduce((a, b) => a + b, 0);
  out.push("", `Masses molaires calculées : ${total}.`, ...Object.entries(VERDICTS).map(([v, t]) => `  ${r.masses[v]}\t${t}`));
  for (const v of Object.keys(VERDICTS)) {
    const l = r.listes.masses.filter(f => f.verdict === v);
    if (l.length) out.push("", `Masses ${VERDICTS[v]} (${l.length}) :`, ...l.map(ligneMasse));
  }
  if (r.listes.autresMasses.length) out.push("", `Autres masses fausses, formule confirmée, sans que le calcul les explique (${r.listes.autresMasses.length}, → ${r.autresMasses ? "corrigées, --autres-masses" : "gardées"}) :`, ...r.listes.autresMasses.map(ligneMasse));
  if (r.listes.desaccords.length) {
    out.push("", `La formule et la masse exacte ne parlent pas de la même molécule (${r.listes.desaccords.length}, à revoir, ce signalement n'écrit rien) :`);
    out.push(...r.listes.desaccords.map(f => `  ${f.id}\t${f.valeur}\t${f.nom}\t(formule : ${f.formule} ; PubChem : ${f.exacte})`));
  }
  for (const [titre, l] of [["Autres volatilités", r.listes.volatilites], ["Autres intensités", r.listes.intensites]]) {
    if (l.length) out.push("", `${titre}, sans source non plus (${l.length}) :`, ...l.map(f => `  ${f.id}\t${f.valeur}\t${f.nom}`));
  }
  out.push("", `Fiches : ${r.aEcrire} à écrire, ${r.ecrites} écrites.`);
  out.push(r.ecrit ? `Écrit : chaque fiche archivée d'abord (archive_valeurs, origine « ${ORIGINE_D2A} »).` : "Rien n'est écrit (--appliquer pour écrire).");
  return out.join("\n");
}

lancer(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const e = argv.find(a => a.startsWith("--entre="));
  const inconnues = argv.filter(a => a !== e && !["--liste", "--appliquer", "--toutes", "--autres-masses", "--json"].includes(a));
  if (inconnues.length || (argv.includes("--liste") && argv.includes("--appliquer"))) {
    console.error(inconnues.length ? `Options inconnues : ${inconnues.join(" ")}` : "--liste ou --appliquer, pas les deux.");
    return 2;
  }
  const r = await executer({
    appliquer: argv.includes("--appliquer"),
    toutes: argv.includes("--toutes"),
    autresMasses: argv.includes("--autres-masses"),
    entre: e ? lireEntre(e.slice("--entre=".length)) : null,
  });
  console.log(argv.includes("--json") ? JSON.stringify(r, null, 2) : decrire(r));
  return 0;
});
