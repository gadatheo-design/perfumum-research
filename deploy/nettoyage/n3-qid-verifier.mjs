#!/usr/bin/env node
/**
 * Lot N3a, étape 1 : vérifier sur Wikidata les QID candidats des fiches d'espèce
 * (deploy/nettoyage/n3/n3-qid-a-verifier.tsv). Lecture seule : rien n'est écrit dans la base.
 *
 *   node deploy/nettoyage/n3-qid-verifier.mjs            lit Wikidata, compare au fichier versionné
 *   node deploy/nettoyage/n3-qid-verifier.mjs --ecrire   (ré)écrit deploy/nettoyage/n3/n3-qid-verifies.tsv
 *   … --json                                              le résultat en JSON
 *   … --annexe=n4f                                        lot N4f : les fichiers de deploy/nettoyage/n4f/
 *
 * Pour chaque QID : le nom de taxon (P225), le rang (P105) et la nature (P31), par le point
 * SPARQL de Wikidata (comme server/utils/sparql.ts). Verdict d'un candidat :
 * - « ok » : un P225 égal au binôme attendu (casse, espaces et signe × ignorés : « Rosa × alba »
 *   = « Rosa alba ») et l'élément est un taxon ;
 * - « écart » : aucun P225 égal (le détail dit lequel), ou l'élément n'est pas un taxon ;
 * - « introuvable » : l'élément n'existe pas, ou il a été fusionné (redirection suivie et dite).
 * Est un taxon un élément dont une nature (P31) est l'une de TAXONS, ou dont la nature est son
 * propre rang (un élément « nature : espèce, rang : espèce », mal typé sur Wikidata).
 *
 * Une clé à plusieurs candidats retient le candidat « ok » ; si plusieurs le sont (doublons
 * Wikidata), le plus petit numéro, les autres listés. Sans candidat « ok », aucun QID n'est
 * retenu : verdict « écart » si un candidat est en écart, sinon « introuvable ».
 *
 * Seuls les QID retenus (verdict « ok ») sont écrits en base, par n2-creations --annexe=n3 et
 * n3-qid ; le fichier versionné est celui qu'ils lisent. Sans --ecrire, le script dit si
 * Wikidata donne encore le même résultat (code 0) ou non (code 3), sans rien écrire.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { lancer } from "./commun.mjs";

export const DOSSIER_N3 = new URL("./n3/", import.meta.url);
export const FICHIER_A_VERIFIER = "n3-qid-a-verifier.tsv";
export const FICHIER_VERIFIES = "n3-qid-verifies.tsv";
/** Les annexes que ce script vérifie : leur dossier et leurs deux fichiers. */
export const ANNEXES_QID = {
  n3: { dossier: DOSSIER_N3, aVerifier: FICHIER_A_VERIFIER, verifies: FICHIER_VERIFIES },
  n4f: { dossier: new URL("./n4f/", import.meta.url), aVerifier: "n4f-qid-a-verifier.tsv", verifies: "n4f-qid-verifies.tsv" },
};
export const POINT_SPARQL = "https://query.wikidata.org/sparql";
export const PAQUET_QID = 80;

/** Natures (P31) qui font d'un élément un taxon. */
export const TAXONS = new Map([
  ["Q16521", "taxon"],
  ["Q136343650", "taxon hybride"],
  ["Q42621", "hybride"],
  ["Q310890", "taxon monotypique"],
  ["Q23038290", "taxon fossile"],
]);

export const COLONNES = ["clé", "binôme", "QID retenu", "verdict", "détail"];

const ENTITE = "http://www.wikidata.org/entity/";
const QID = /^Q[1-9]\d*$/;

/** Le binôme comparé : sans casse, sans signe ×, espaces réduits. */
export const normaliser = s => String(s ?? "").replace(/×/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

/** « Q165137, Q193178 » → ["Q165137", "Q193178"]. */
export const candidats = texte =>
  String(texte ?? "")
    .split(/[\s,;]+/)
    .map(s => s.trim().toUpperCase())
    .filter(Boolean);

const numero = qid => Number(String(qid).slice(1));

/** Lit un fichier d'une annexe, N3 par défaut (tabulations, une ligne d'en-tête). */
export function lireTsvN3(nom, dossier = DOSSIER_N3) {
  const texte = readFileSync(new URL(nom, dossier), "utf8").replace(/\r/g, "");
  const [tete, ...corps] = texte.split("\n").filter(l => l.trim() !== "");
  const entetes = tete.split("\t");
  return corps.map(l => {
    const champs = l.split("\t");
    return Object.fromEntries(entetes.map((e, i) => [e, (champs[i] ?? "").trim()]));
  });
}

// ─── Wikidata ───────────────────────────────────────────────────────────────

/** La requête qui lit P225, P105, P31, la redirection et l'existence d'un paquet de QID. */
export function requeteElements(qids) {
  return `SELECT ?item
  (GROUP_CONCAT(DISTINCT ?nom; separator="|") AS ?noms)
  (GROUP_CONCAT(DISTINCT STRAFTER(STR(?rang), "${ENTITE}"); separator="|") AS ?rangs)
  (GROUP_CONCAT(DISTINCT STRAFTER(STR(?nature), "${ENTITE}"); separator="|") AS ?natures)
  (SAMPLE(STRAFTER(STR(?cible), "${ENTITE}")) AS ?redirige)
  (SAMPLE(?version) AS ?existe)
WHERE {
  VALUES ?item { ${qids.map(q => `wd:${q}`).join(" ")} }
  OPTIONAL { ?item wdt:P225 ?nom }
  OPTIONAL { ?item wdt:P105 ?rang }
  OPTIONAL { ?item wdt:P31 ?nature }
  OPTIONAL { ?item owl:sameAs ?cible }
  OPTIONAL { ?item schema:version ?version }
}
GROUP BY ?item
ORDER BY ?item`;
}

/** La requête des libellés (français, sinon anglais) des rangs et natures rencontrés. */
export function requeteLibelles(qids) {
  return `SELECT ?c ?fr ?en WHERE {
  VALUES ?c { ${qids.map(q => `wd:${q}`).join(" ")} }
  OPTIONAL { ?c rdfs:label ?fr FILTER(LANG(?fr) = "fr") }
  OPTIONAL { ?c rdfs:label ?en FILTER(LANG(?en) = "en") }
}
ORDER BY ?c`;
}

function userAgent() {
  const contact = process.env.PUBLIC_CONTACT_EMAIL;
  const site = (process.env.PUBLIC_BASE_URL ?? "").replace(/\/$/, "");
  if (contact && site) return `PERFUMUM-Research/1.0 (${site}; ${contact}) Node.js/fetch`;
  return "PERFUMUM-Research/1.0 (deploy/nettoyage/n3-qid-verifier.mjs) Node.js/fetch";
}

/** Interroge le point SPARQL de Wikidata ; reprend après un 429 ou un 503 (quatre essais). */
export async function interrogerWikidata(requete, { essais = 4, attente = 2000 } = {}) {
  for (let essai = 1; ; essai++) {
    const reponse = await fetch(POINT_SPARQL, {
      method: "POST",
      headers: {
        Accept: "application/sparql-results+json",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": userAgent(),
      },
      body: new URLSearchParams({ query: requete, format: "json" }),
      signal: AbortSignal.timeout(60_000),
    });
    if ((reponse.status === 429 || reponse.status === 503) && essai < essais) {
      const apres = Number(reponse.headers.get("Retry-After"));
      await new Promise(r => setTimeout(r, Number.isFinite(apres) && apres > 0 ? Math.min(apres * 1000, 30_000) : attente * essai));
      continue;
    }
    if (!reponse.ok) throw new Error(`Wikidata SPARQL : HTTP ${reponse.status}`);
    const json = await reponse.json();
    return json?.results?.bindings ?? [];
  }
}

const valeur = (b, cle) => b?.[cle]?.value ?? "";
const liste = (b, cle) => valeur(b, cle).split("|").filter(Boolean);

/** Lit les éléments (et les cibles de leurs redirections) : QID → { existe, noms, rangs, natures, redirige }. */
export async function lireElements(qids, interroger) {
  const elements = new Map();
  const lire = async aLire => {
    for (let i = 0; i < aLire.length; i += PAQUET_QID) {
      const paquet = aLire.slice(i, i + PAQUET_QID);
      const bindings = await interroger(requeteElements(paquet));
      for (const b of bindings) {
        const qid = valeur(b, "item").replace(ENTITE, "");
        elements.set(qid, {
          existe: valeur(b, "existe") !== "",
          noms: liste(b, "noms"),
          rangs: liste(b, "rangs"),
          natures: liste(b, "natures"),
          redirige: valeur(b, "redirige") || null,
        });
      }
      for (const q of paquet) if (!elements.has(q)) elements.set(q, { existe: false, noms: [], rangs: [], natures: [], redirige: null });
    }
  };
  await lire([...new Set(qids)]);
  const cibles = [...new Set([...elements.values()].map(e => e.redirige).filter(q => q && !elements.has(q)))];
  if (cibles.length) await lire(cibles);
  return elements;
}

/** Les libellés des rangs et natures : QID → « espèce ». */
export async function lireLibelles(elements, interroger) {
  const qids = [...new Set([...elements.values()].flatMap(e => [...e.rangs, ...e.natures]))].filter(q => QID.test(q)).sort((a, b) => numero(a) - numero(b));
  const libelles = new Map();
  for (let i = 0; i < qids.length; i += PAQUET_QID) {
    for (const b of await interroger(requeteLibelles(qids.slice(i, i + PAQUET_QID)))) {
      const qid = valeur(b, "c").replace(ENTITE, "");
      if (!libelles.has(qid) || valeur(b, "fr")) libelles.set(qid, valeur(b, "fr") || valeur(b, "en"));
    }
  }
  return libelles;
}

// ─── Verdicts ───────────────────────────────────────────────────────────────

const nommer = (qids, libelles) => qids.map(q => (libelles.get(q) ? `${libelles.get(q)} (${q})` : q)).join(", ");

export function estTaxon(e) {
  return e.natures.some(n => TAXONS.has(n)) || e.natures.some(n => e.rangs.includes(n));
}

/** Ce que Wikidata dit d'un élément, en une phrase. */
function portrait(e, libelles, different = null) {
  const noms = e.noms.map(n => `« ${n} »`).join(", ");
  const morceaux = [e.noms.length ? `P225 ${noms}${different ? ` ≠ « ${different} »` : ""}` : "aucun nom de taxon (P225)"];
  if (e.rangs.length) morceaux.push(`rang ${nommer(e.rangs, libelles)}`);
  morceaux.push(e.natures.length ? `nature ${nommer(e.natures, libelles)}` : "aucune nature (P31)");
  return morceaux.join(" ; ");
}

/** Le verdict d'un candidat : { qid, verdict, detail }. */
export function jugerCandidat(qid, binome, elements, libelles = new Map()) {
  const e = elements.get(qid);
  if (!QID.test(qid)) return { qid, verdict: "introuvable", detail: `« ${qid} » n'est pas un QID` };
  if (!e || (!e.existe && !e.redirige)) return { qid, verdict: "introuvable", detail: `${qid} n'existe pas sur Wikidata (supprimé ou jamais créé)` };
  if (e.redirige) {
    const c = elements.get(e.redirige);
    const egal = c?.noms.some(n => normaliser(n) === normaliser(binome)) && estTaxon(c);
    const dit = c ? `${portrait(c, libelles)}${egal ? " : le taxon attendu, QID à corriger dans l'annexe" : ""}` : "cible non lue";
    return { qid, verdict: "introuvable", detail: `${qid} a été fusionné dans ${e.redirige} (${dit})`, redirige: e.redirige };
  }
  const egal = e.noms.some(n => normaliser(n) === normaliser(binome));
  const taxon = estTaxon(e);
  if (egal && taxon) {
    const malType = !e.natures.some(n => TAXONS.has(n));
    return { qid, verdict: "ok", detail: `${portrait(e, libelles)}${malType ? " (le rang écrit comme nature : un taxon mal typé sur Wikidata)" : ""}` };
  }
  if (egal) return { qid, verdict: "écart", detail: `${portrait(e, libelles)} : P225 égal, mais pas un taxon` };
  return { qid, verdict: "écart", detail: `${portrait(e, libelles, binome)}${taxon ? "" : " : pas un taxon"}` };
}

/** Le verdict d'une clé, d'après ceux de ses candidats. */
export function jugerCle(cle, binome, jugements) {
  const ok = jugements.filter(j => j.verdict === "ok").sort((a, b) => numero(a.qid) - numero(b.qid));
  const autres = jugements.filter(j => j.verdict !== "ok");
  const dire = j => `${j.qid} ${j.verdict} : ${j.detail}`;
  if (ok.length) {
    const [retenu, ...doublons] = ok;
    const morceaux = [jugements.length > 1 ? `${retenu.qid} retenu : ${retenu.detail}` : retenu.detail];
    if (doublons.length) morceaux.push(`doublons Wikidata, aussi « ok » : ${doublons.map(d => d.qid).join(", ")}`);
    if (autres.length) morceaux.push(`autres candidats : ${autres.map(dire).join(" | ")}`);
    return { cle, binome, qid: retenu.qid, verdict: "ok", detail: morceaux.join(" ; "), doublons: doublons.map(d => d.qid) };
  }
  const verdict = jugements.some(j => j.verdict === "écart") ? "écart" : "introuvable";
  const detail = jugements.length > 1 ? jugements.map(dire).join(" | ") : (jugements[0]?.detail ?? "aucun candidat");
  return { cle, binome, qid: "", verdict, detail, doublons: [] };
}

/** Vérifie les lignes de n3-qid-a-verifier.tsv. `interroger(requête)` rend les bindings SPARQL. */
export async function verifier(lignes, { interroger = interrogerWikidata } = {}) {
  const tous = lignes.flatMap(l => candidats(l["QID candidats"])).filter(q => QID.test(q));
  const elements = await lireElements(tous, interroger);
  const libelles = await lireLibelles(elements, interroger);
  const cles = lignes.map(l => {
    const binome = l["binôme attendu"];
    const jugements = candidats(l["QID candidats"]).map(q => jugerCandidat(q, binome, elements, libelles));
    return { ...jugerCle(l["clé"], binome, jugements), candidats: jugements };
  });
  const comptes = { cles: cles.length, ok: 0, "écart": 0, introuvable: 0, candidats: tous.length };
  for (const c of cles) comptes[c.verdict]++;
  return { cles, comptes };
}

// ─── Fichier versionné ──────────────────────────────────────────────────────

const propre = s => String(s ?? "").replace(/[\t\r\n]+/g, " ").trim();

export function enTsv(resultat) {
  const lignes = [COLONNES.join("\t"), ...resultat.cles.map(c => [c.cle, c.binome, c.qid, c.verdict, c.detail].map(propre).join("\t"))];
  return `${lignes.join("\n")}\n`;
}

/** Les QID retenus du fichier versionné : clé → { qid, verdict, detail } (QID vide hors « ok »). */
export function lireVerifies(dossier = DOSSIER_N3, fichier = FICHIER_VERIFIES) {
  const lignes = lireTsvN3(fichier, dossier);
  return new Map(lignes.map(l => [l["clé"], { qid: l.verdict === "ok" ? l["QID retenu"] : "", verdict: l.verdict, detail: l["détail"], binome: l["binôme"] }]));
}

/** Différences entre le résultat du jour et le fichier versionné (clé, QID retenu, verdict). */
export function comparer(resultat, versionne, annexe = "n3") {
  const ecarts = [];
  for (const c of resultat.cles) {
    const v = versionne.get(c.cle);
    if (!v) ecarts.push(`${c.cle} : absente du fichier versionné`);
    else if (v.qid !== c.qid || v.verdict !== c.verdict) ecarts.push(`${c.cle} : fichier « ${v.verdict} » ${v.qid || "(sans QID)"}, Wikidata aujourd'hui « ${c.verdict} » ${c.qid || "(sans QID)"}`);
  }
  for (const cle of versionne.keys()) if (!resultat.cles.some(c => c.cle === cle)) ecarts.push(`${cle} : dans le fichier versionné, plus dans ${ANNEXES_QID[annexe].aVerifier}`);
  return ecarts;
}

export function decrire(resultat, { ecarts = null, ecrit = false, annexe = "n3" } = {}) {
  const a = ANNEXES_QID[annexe];
  const c = resultat.comptes;
  const out = [`=== QID des fiches d'espèce (${a.aVerifier}) ===`];
  for (const v of ["écart", "introuvable"]) {
    const lignes = resultat.cles.filter(k => k.verdict === v);
    if (!lignes.length) continue;
    out.push(`--- ${v} (${lignes.length}) : aucun QID ne sera écrit ---`);
    for (const k of lignes) out.push(`${k.cle} ${k.binome} : ${k.detail}`);
  }
  const doublons = resultat.cles.filter(k => k.doublons?.length);
  if (doublons.length) {
    out.push(`--- doublons Wikidata (${doublons.length}) : le plus petit numéro retenu ---`);
    for (const k of doublons) out.push(`${k.cle} ${k.binome} : ${k.qid} retenu ; aussi « ok » : ${k.doublons.join(", ")}`);
  }
  out.push(`Total : ${c.cles} clés, ${c.candidats} candidats — ${c.ok} « ok », ${c["écart"]} « écart », ${c.introuvable} « introuvable ».`);
  if (ecrit) out.push(`Écrit : deploy/nettoyage/${annexe}/${a.verifies}.`);
  else if (ecarts) out.push(ecarts.length ? `DIFFÉRENT du fichier versionné (${ecarts.length}) :\n${ecarts.map(e => `  ${e}`).join("\n")}` : `Identique au fichier versionné (${a.verifies}). Rien n'a été écrit.`);
  return out.join("\n");
}

export function lireOptions(argv) {
  const o = { ecrire: false, json: false, annexe: "n3", inconnues: [] };
  for (const a of argv) {
    if (a === "--liste") continue;
    else if (a === "--ecrire") o.ecrire = true;
    else if (a === "--json") o.json = true;
    else if (a.startsWith("--annexe=") && Object.hasOwn(ANNEXES_QID, a.slice("--annexe=".length))) o.annexe = a.slice("--annexe=".length);
    else o.inconnues.push(a);
  }
  return o;
}

lancer(import.meta.url, async () => {
  const { ecrire, json, annexe, inconnues } = lireOptions(process.argv.slice(2));
  if (inconnues.length) {
    console.error(`Options inconnues : ${inconnues.join(" ")}`);
    return 2;
  }
  const a = ANNEXES_QID[annexe];
  const resultat = await verifier(lireTsvN3(a.aVerifier, a.dossier));
  if (ecrire) {
    writeFileSync(new URL(a.verifies, a.dossier), enTsv(resultat));
    console.log(json ? JSON.stringify(resultat, null, 2) : decrire(resultat, { ecrit: true, annexe }));
    return 0;
  }
  let ecarts = [];
  try {
    ecarts = comparer(resultat, lireVerifies(a.dossier, a.verifies), annexe);
  } catch (e) {
    ecarts = [`fichier versionné illisible : ${e.message}`];
  }
  console.log(json ? JSON.stringify({ ...resultat, ecarts }, null, 2) : decrire(resultat, { ecarts, annexe }));
  return ecarts.length ? 3 : 0;
});
