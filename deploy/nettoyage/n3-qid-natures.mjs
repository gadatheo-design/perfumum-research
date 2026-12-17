#!/usr/bin/env node
/**
 * Lot N3a, complément du 17.12 : ce que désigne un QID.
 *
 *   node deploy/nettoyage/n3-qid-natures.mjs            compare au fichier versionné, n'écrit rien
 *   node deploy/nettoyage/n3-qid-natures.mjs --ecrire   réécrit deploy/nettoyage/n3/n3-qid-natures.tsv
 *   [--json]
 *
 * Pour chaque QID du fichier des cibles de LOTUS (deploy/nettoyage/n2/n2-lotus-cibles.tsv), lit sur
 * Wikidata (service SPARQL public) : s'il existe, ou dans quel élément il a été fusionné ; son
 * libellé ; son nom de taxon (P225) ; sa nature (P31) ; s'il est un taxon (même règle que
 * n3-qid-verifier) ; son règne, en remontant P171 jusqu'à Plantae, Viridiplantae, Animalia, Fungi,
 * Bacteria ou Archaea. Il désigne une plante s'il est un taxon de Plantae ou de Viridiplantae.
 * Un QID fusionné est jugé sur l'élément qui l'a absorbé ; un QID absent n'est pas une plante.
 *
 * n3-qid lit le fichier versionné (pas le réseau) pour décider d'une matière dont le QID n'est pas
 * celui de son espèce : vidé s'il ne désigne pas une plante, signalé sinon. Ne touche pas la base.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { lancer } from "./commun.mjs";
import { DOSSIER_N3, estTaxon, interrogerWikidata, lireElements, lireLibelles, lireTsvN3, requeteLibelles } from "./n3-qid-verifier.mjs";

export const FICHIER_NATURES = "n3-qid-natures.tsv";
export const DOSSIER_CIBLES = new URL("./n2/", import.meta.url);
export const FICHIER_CIBLES = "n2-lotus-cibles.tsv";
export const COLONNES_NATURES = ["QID", "existe", "libellé", "P225", "nature", "taxon", "règne", "plante"];
export const REGNES = new Map([
  ["Q756", "Plantae"],
  ["Q879246", "Viridiplantae"],
  ["Q729", "Animalia"],
  ["Q764", "Fungi"],
  ["Q10876", "Bacteria"],
  ["Q10872", "Archaea"],
]);
const REGNES_PLANTES = new Set(["Plantae", "Viridiplantae"]);
const PAQUET_REGNES = 40;
const ENTITE = "http://www.wikidata.org/entity/";
const numero = qid => Number(String(qid).slice(1));
const parNumero = qids => [...new Set(qids)].sort((a, b) => numero(a) - numero(b));
const valeur = (b, cle) => b?.[cle]?.value ?? "";
const propre = s => String(s ?? "").replace(/[\t\r\n]+/g, " ").trim();

/** La requête des règnes : les règnes que la chaîne P171 d'un taxon atteint. */
export function requeteRegnes(qids) {
  return `SELECT ?item (GROUP_CONCAT(DISTINCT STRAFTER(STR(?regne), "${ENTITE}"); separator="|") AS ?regnes)
WHERE {
  VALUES ?item { ${qids.map(q => `wd:${q}`).join(" ")} }
  VALUES ?regne { ${[...REGNES.keys()].map(q => `wd:${q}`).join(" ")} }
  ?item wdt:P171* ?regne .
}
GROUP BY ?item
ORDER BY ?item`;
}

async function lireRegnes(qids, interroger) {
  const regnes = new Map();
  for (let i = 0; i < qids.length; i += PAQUET_REGNES) {
    for (const b of await interroger(requeteRegnes(qids.slice(i, i + PAQUET_REGNES)))) {
      const noms = valeur(b, "regnes").split("|").filter(Boolean).map(q => REGNES.get(q) ?? q);
      // Un taxon de Viridiplantae est souvent aussi rangé sous Plantae : un seul nom, celui des plantes d'abord.
      const plantes = noms.filter(n => REGNES_PLANTES.has(n));
      const autres = noms.filter(n => !REGNES_PLANTES.has(n));
      regnes.set(valeur(b, "item").replace(ENTITE, ""), [...(plantes.includes("Plantae") ? ["Plantae"] : plantes), ...autres].join(", "));
    }
  }
  return regnes;
}

async function lireLibellesDesElements(qids, interroger) {
  const libelles = new Map();
  for (let i = 0; i < qids.length; i += 80) {
    for (const b of await interroger(requeteLibelles(qids.slice(i, i + 80)))) {
      const qid = valeur(b, "c").replace(ENTITE, "");
      if (!libelles.has(qid) || valeur(b, "fr")) libelles.set(qid, valeur(b, "fr") || valeur(b, "en"));
    }
  }
  return libelles;
}

const absent = (qid, existe = "non") => ({ qid, existe, libelle: "", p225: "", nature: "", taxon: false, regne: "", plante: false });

/** Ce que désigne chaque QID : QID → { qid, existe, libelle, p225, nature, taxon, regne, plante }. */
export async function lireNatures(qids, { interroger = interrogerWikidata } = {}) {
  const elements = await lireElements(qids, interroger);
  const jugeSur = q => elements.get(q)?.redirige ?? q;
  const presents = parNumero(qids.map(jugeSur).filter(q => elements.get(q)?.existe));
  const libellesNatures = await lireLibelles(new Map(presents.map(q => [q, elements.get(q)])), interroger);
  const libelles = await lireLibellesDesElements(presents, interroger);
  const regnes = await lireRegnes(presents.filter(q => estTaxon(elements.get(q))), interroger);
  const natures = new Map();
  for (const q of qids) {
    const cible = jugeSur(q);
    const e = elements.get(cible);
    const existe = cible !== q ? `fusionné dans ${cible}` : "oui";
    if (!e?.existe) {
      natures.set(q, absent(q, cible !== q ? `${existe} (absent)` : "non"));
      continue;
    }
    const taxon = estTaxon(e);
    const regne = taxon ? (regnes.get(cible) ?? "") : "";
    natures.set(q, {
      qid: q,
      existe,
      libelle: propre(libelles.get(cible)),
      p225: propre(e.noms.join(" | ")),
      nature: propre(e.natures.map(n => (libellesNatures.get(n) ? `${libellesNatures.get(n)} (${n})` : n)).join(", ")),
      taxon,
      regne,
      plante: taxon && REGNES_PLANTES.has(regne),
    });
  }
  return natures;
}

const ouiNon = b => (b ? "oui" : "non");

export function enTsv(natures, qids) {
  const lignes = qids.map(q => {
    const n = natures.get(q) ?? absent(q);
    return [n.qid, n.existe, n.libelle, n.p225, n.nature, ouiNon(n.taxon), n.regne, ouiNon(n.plante)].map(propre).join("\t");
  });
  return `${[COLONNES_NATURES.join("\t"), ...lignes].join("\n")}\n`;
}

export function depuisTsv(texte) {
  const [tete, ...corps] = texte.replace(/\r/g, "").split("\n").filter(l => l.trim());
  const h = tete.split("\t");
  const natures = new Map();
  for (const l of corps) {
    const c = Object.fromEntries(l.split("\t").map((v, i) => [h[i], v]));
    natures.set(c.QID, {
      qid: c.QID,
      existe: c.existe ?? "",
      libelle: c["libellé"] ?? "",
      p225: c.P225 ?? "",
      nature: c.nature ?? "",
      taxon: c.taxon === "oui",
      regne: c["règne"] ?? "",
      plante: c.plante === "oui",
    });
  }
  return natures;
}

/** Le fichier versionné : QID → nature. Erreur claire s'il manque. */
export function lireNaturesVersionnees(dossier = DOSSIER_N3) {
  try {
    return depuisTsv(readFileSync(new URL(FICHIER_NATURES, dossier), "utf8"));
  } catch (e) {
    throw new Error(`${FICHIER_NATURES} illisible (${e.message}) : le refaire par node deploy/nettoyage/n3-qid-natures.mjs --ecrire`);
  }
}

export const qidsDesCibles = () => lireTsvN3(FICHIER_CIBLES, DOSSIER_CIBLES).map(l => l.QID).filter(Boolean);

export function comparer(natures, qids, versionne) {
  const ecarts = [];
  for (const q of qids) {
    const a = enTsv(new Map([[q, natures.get(q)]]), [q]);
    const b = versionne.has(q) ? enTsv(new Map([[q, versionne.get(q)]]), [q]) : null;
    if (b === null) ecarts.push(`${q} : absent du fichier versionné`);
    else if (a !== b) ecarts.push(`${q} : ${a.split("\n")[1]} (versionné : ${b.split("\n")[1]})`);
  }
  for (const q of versionne.keys()) if (!qids.includes(q)) ecarts.push(`${q} : dans le fichier versionné, plus dans ${FICHIER_CIBLES}`);
  return ecarts;
}

export function decrire(natures, qids, { ecarts = null, ecrit = false } = {}) {
  const toutes = qids.map(q => natures.get(q));
  const non = toutes.filter(n => !n.plante);
  const out = [`=== Ce que désignent les QID de ${FICHIER_CIBLES} ===`, `--- pas une plante (${non.length}) ---`];
  for (const n of non) {
    const quoi = n.existe.startsWith("non") ? "absent de Wikidata" : `${n.libelle || "sans libellé"} ; ${n.nature || "aucune nature"}${n.taxon ? ` ; règne ${n.regne || "inconnu"}` : " ; pas un taxon"}`;
    out.push(`${n.qid}${n.existe.startsWith("fusionné") ? ` (${n.existe})` : ""} : ${quoi}`);
  }
  out.push(`Total : ${qids.length} QID — ${toutes.length - non.length} plantes, ${non.length} autres.`);
  if (ecrit) out.push(`Écrit : deploy/nettoyage/n3/${FICHIER_NATURES}.`);
  else if (ecarts) out.push(ecarts.length ? `DIFFÉRENT du fichier versionné (${ecarts.length}) :\n${ecarts.map(e => `  ${e}`).join("\n")}` : `Identique au fichier versionné (${FICHIER_NATURES}). Rien n'a été écrit.`);
  return out.join("\n");
}

lancer(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const inconnues = argv.filter(a => !["--ecrire", "--json", "--liste"].includes(a));
  if (inconnues.length) {
    console.error(`Options inconnues : ${inconnues.join(" ")}`);
    return 2;
  }
  const qids = qidsDesCibles();
  const natures = await lireNatures(qids);
  if (argv.includes("--ecrire")) {
    writeFileSync(new URL(FICHIER_NATURES, DOSSIER_N3), enTsv(natures, qids));
    console.log(argv.includes("--json") ? JSON.stringify([...natures.values()], null, 2) : decrire(natures, qids, { ecrit: true }));
    return 0;
  }
  let ecarts;
  try {
    ecarts = comparer(natures, qids, lireNaturesVersionnees());
  } catch (e) {
    ecarts = [e.message];
  }
  console.log(argv.includes("--json") ? JSON.stringify({ natures: [...natures.values()], ecarts }, null, 2) : decrire(natures, qids, { ecarts }));
  return ecarts.length ? 3 : 0;
});
