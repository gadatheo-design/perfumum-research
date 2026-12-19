#!/usr/bin/env node
/**
 * Lot N3b : les lectures du réseau, en lecture seule. Rien n'est écrit dans la base.
 *
 *   node deploy/nettoyage/n3b-verifier.mjs [--partie=<partie>] [--ecrire] [--json]
 *
 * Cinq parties, chacune un fichier versionné de deploy/nettoyage/n3/ (identifiants publics) que
 * les scripts du lot lisent ensuite sans réseau :
 *   identifiants  n3-identifiants-verifies.tsv   Wikidata, GBIF   (n3-identifiants-differents.tsv)
 *   corrections   n3-corrections-verifiees.tsv   Wikidata         (n3-corrections.tsv)
 *   restes        n3-restes-verifies.tsv         Wikidata         (n3-restes.tsv)
 *   produits      n3-produits-proposes.tsv       Wikidata         (matières rattachées des annexes)
 *   molecules     n3-molecules-verifiees.tsv     PubChem          (n3-molecules.tsv)
 *   n3e           n3e-verifies.tsv               Wikidata, PubChem (n3e-decisions.tsv, lot N3e)
 *   categories    n3d-categories-verifiees.tsv   Wikidata         (C-categories.tsv : C4, C6 ; lot N3d)
 * Sans --ecrire, le script relit le réseau et dit si le résultat est encore celui du fichier
 * versionné (code 0) ou non (code 3). Avec --ecrire, il réécrit les fichiers.
 *
 * Règles (brief du lot N3b) :
 * - un QID est juste pour une fiche si l'élément existe, est un taxon de plante (règne Plantae ou
 *   Viridiplantae, n3-qid-natures), porte en P225 le nom de la fiche (casse, signe × et marques de
 *   rang ignorés) et a le rang attendu (espèce ou nothoespèce ; sous-espèce pour une sous-espèce ;
 *   genre pour un genre). Deux QID justes (doublon Wikidata) : le plus petit numéro, dit ;
 * - une clé GBIF est juste si son taxonomicStatus est ACCEPTED pour ce nom et ce rang ; une clé
 *   SYNONYM renvoie à son acceptedKey, jugée à son tour ;
 * - une molécule est jugée par PubChem sur son numéro CAS : un seul CID, dont les synonymes portent
 *   ce CAS ; ses CID, InChIKey, InChI, SMILES, formule et masses sont alors la référence.
 *
 * Réseau : query.wikidata.org (SPARQL), api.gbif.org, pubchem.ncbi.nlm.nih.gov. Les tests rejouent
 * des réponses enregistrées (tools/enregistrer-reponses-n3b.ts) : `reseau` s'injecte.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { lancer } from "./commun.mjs";
import { DOSSIER_N3, interrogerWikidata, lireElements, lireLibelles, lireTsvN3, normaliser } from "./n3-qid-verifier.mjs";
import { lireNatures, lireNaturesVersionnees } from "./n3-qid-natures.mjs";

export const RANG = { espece: "Q7432", nothoespece: "Q1306176", sousEspece: "Q68947", variete: "Q767728", genre: "Q34740" };
const RANGS_ESPECE = [RANG.espece, RANG.nothoespece];
const ENTITE = "http://www.wikidata.org/entity/";
const QID = /^Q[1-9]\d*$/;
const numero = qid => Number(String(qid).slice(1));
const parNumero = qids => [...new Set(qids.filter(q => QID.test(q)))].sort((a, b) => numero(a) - numero(b));
const propre = s => String(s ?? "").replace(/[\t\r\n]+/g, " ").replace(/\s+/g, " ").trim();
const valeur = (b, cle) => b?.[cle]?.value ?? "";

/** Un nom de taxon comparé : sans casse, sans signe ×, sans marque de rang (subsp., var., f.). */
export const normaliserNom = s => normaliser(String(s ?? "").replace(/\b(subsp|ssp|var|f|nothosubsp)\.\s*/gi, " "));
const memeNom = (a, b) => normaliserNom(a) !== "" && normaliserNom(a) === normaliserNom(b);

export const PARTIES = {
  identifiants: { fichier: "n3-identifiants-verifies.tsv", colonnes: ["fiche", "champ", "valeur gardée", "valeur absorbée", "valeur retenue", "preuve"] },
  corrections: { fichier: "n3-corrections-verifiees.tsv", colonnes: ["fiche", "champ", "valeur actuelle", "valeur retenue", "action", "preuve"] },
  restes: { fichier: "n3-restes-verifies.tsv", colonnes: ["fiche ou ligne", "champ", "valeur actuelle", "valeur retenue", "action", "preuve"] },
  produits: { fichier: "n3-produits-proposes.tsv", colonnes: ["matière", "nom", "espèce", "QID de l'espèce", "produit", "libellé", "nature du produit", "relation"] },
  molecules: { fichier: "n3-molecules-verifiees.tsv", colonnes: ["molécule", "nom", "CAS", "champ", "valeur actuelle", "valeur PubChem", "verdict", "preuve"] },
  n3e: { fichier: "n3e-verifies.tsv", colonnes: ["etape", "fiche", "QID ou CID", "champ", "valeur", "verdict", "preuve"] },
  categories: { fichier: "n3d-categories-verifiees.tsv", colonnes: ["catégorie", "fiche", "nom", "champ", "valeur actuelle", "valeur retenue", "verdict", "preuve"] },
};

// ─── Réseau ─────────────────────────────────────────────────────────────────

const AGENT = "PERFUMUM-Research/1.0 (deploy/nettoyage/n3b-verifier.mjs) Node.js/fetch";
const pause = ms => new Promise(r => setTimeout(r, ms));

/** Un JSON ; 404 rend { introuvable: true } ; reprend après un 429 ou un 503 (quatre essais). */
async function lireJson(url, { essais = 4 } = {}) {
  for (let essai = 1; ; essai++) {
    const r = await fetch(url, { headers: { Accept: "application/json", "User-Agent": AGENT }, signal: AbortSignal.timeout(60_000) });
    if ((r.status === 429 || r.status === 503) && essai < essais) {
      await pause(2000 * essai);
      continue;
    }
    if (r.status === 404) return { introuvable: true };
    if (!r.ok) throw new Error(`${new URL(url).host} : HTTP ${r.status}`);
    return r.json();
  }
}

export const GBIF = "https://api.gbif.org/v1/species/";
export const PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/";

/** Le réseau réel. PubChem demande au plus cinq requêtes par seconde : une pause de 250 ms. */
export const reseauReel = () => ({
  wikidata: requete => interrogerWikidata(requete),
  gbif: cle => lireJson(`${GBIF}${encodeURIComponent(cle)}`),
  pubchem: async chemin => {
    await pause(250);
    return lireJson(`${PUBCHEM}${chemin}`);
  },
});

// ─── Wikidata : ce qu'est un QID, qui porte un nom ──────────────────────────

/**
 * Ce que Wikidata dit de chaque QID : existe, libellé, P225 (liste), rangs (QID et libellé),
 * nature, taxon, règne, plante. Un QID fusionné est décrit par l'élément qui l'a absorbé.
 */
export async function decrireQids(qids, w) {
  const liste = parNumero(qids);
  if (!liste.length) return new Map();
  const natures = await lireNatures(liste, { interroger: w });
  const elements = await lireElements(liste, w);
  const libelles = await lireLibelles(elements, w);
  const sortie = new Map();
  for (const q of liste) {
    const n = natures.get(q);
    const e = elements.get(elements.get(q)?.redirige ?? q) ?? { rangs: [] };
    sortie.set(q, {
      ...n,
      noms: n.p225 ? n.p225.split(" | ") : [],
      rangs: e.rangs ?? [],
      rangsTexte: (e.rangs ?? []).map(r => libelles.get(r) || r).join(", "),
    });
  }
  return sortie;
}

/** La requête qui trouve les éléments dont le P225 est l'un de ces noms. */
export function requeteParNom(noms) {
  return `SELECT ?nom ?item WHERE {
  VALUES ?nom { ${[...new Set(noms)].sort().map(n => JSON.stringify(n)).join(" ")} }
  ?item wdt:P225 ?nom .
}
ORDER BY ?nom ?item`;
}

/** nom → QID dont le P225 est exactement ce nom (triés). */
export async function chercherParNom(noms, w) {
  const trouves = new Map(noms.map(n => [n, []]));
  if (!noms.length) return trouves;
  for (const b of await w(requeteParNom(noms))) {
    const q = valeur(b, "item").replace(ENTITE, "");
    if (QID.test(q)) trouves.get(valeur(b, "nom"))?.push(q);
  }
  for (const [n, qs] of trouves) trouves.set(n, parNumero(qs));
  return trouves;
}

/** Ce qu'est un QID, en une phrase stable. */
export function portrait(qid, d) {
  if (!d || d.existe === "non" || d.existe.endsWith("(absent)")) return `${qid} n'existe pas sur Wikidata`;
  const fusion = d.existe.startsWith("fusionné") ? ` (${d.existe})` : "";
  const morceaux = [`${qid}${fusion}${d.libelle ? ` « ${d.libelle} »` : ""}`];
  morceaux.push(d.noms.length ? `P225 « ${d.noms.join(" | ")} »` : "aucun P225");
  if (d.rangsTexte) morceaux.push(`rang ${d.rangsTexte}`);
  morceaux.push(d.taxon ? `taxon, règne ${d.regne || "inconnu"}` : `pas un taxon (${d.nature || "aucune nature"})`);
  return morceaux.join(", ");
}

/** Un QID est-il juste pour ce nom et ces rangs ? { ok, pourquoi }. */
export function jugerQid(d, nom, rangs) {
  if (!d || d.existe !== "oui") return { ok: false, pourquoi: d?.existe?.startsWith("fusionné") ? `${d.existe}` : "absent de Wikidata" };
  if (!d.taxon) return { ok: false, pourquoi: "pas un taxon" };
  if (!d.plante) return { ok: false, pourquoi: `taxon du règne ${d.regne || "inconnu"}, pas une plante` };
  if (!d.noms.some(n => memeNom(n, nom))) return { ok: false, pourquoi: `P225 ≠ « ${nom} »` };
  if (rangs && !d.rangs.some(r => rangs.includes(r))) return { ok: false, pourquoi: `rang ${d.rangsTexte || "absent"}, pas celui attendu` };
  return { ok: true, pourquoi: "" };
}

/** Les rangs attendus d'après le nom : sous-espèce, variété, genre (un seul mot), sinon espèce. */
export function rangsAttendus(nom) {
  if (/\bsubsp\.|\bssp\./i.test(nom)) return [RANG.sousEspece];
  if (/\bvar\./i.test(nom)) return [RANG.variete];
  if (!/\s/.test(String(nom).replace(/×/g, "").trim())) return [RANG.genre];
  return RANGS_ESPECE;
}

/** Parmi des QID, le juste ; deux justes : le plus petit numéro (doublon Wikidata). */
function retenir(qids, descriptions, nom, rangs) {
  const jugements = qids.map(q => ({ q, ...jugerQid(descriptions.get(q), nom, rangs) }));
  const ok = jugements.filter(j => j.ok).map(j => j.q);
  const tri = parNumero(ok);
  return { retenu: tri[0] ?? "", doublons: tri.slice(1), jugements };
}

const dire = (jugements, descriptions) => jugements.map(j => `${portrait(j.q, descriptions.get(j.q))}${j.ok ? " : juste" : ` : ${j.pourquoi}`}`).join(" ; ");

// ─── GBIF ───────────────────────────────────────────────────────────────────

const STATUT_SYNONYME = /SYNONYM/;
export const rangGbif = nom => (/\bsubsp\.|\bssp\./i.test(nom) ? "SUBSPECIES" : /\bvar\./i.test(nom) ? "VARIETY" : "SPECIES");

/** Une clé GBIF, et la clé acceptée quand elle est un synonyme : clé → réponse. */
async function lireCleGbif(cle, gbif, lues) {
  if (!cle || lues.has(cle)) return;
  const r = await gbif(cle);
  lues.set(cle, r);
  if (r && !r.introuvable && STATUT_SYNONYME.test(r.taxonomicStatus ?? "") && r.acceptedKey) await lireCleGbif(String(r.acceptedKey), gbif, lues);
}

const decrireGbif = (cle, r) =>
  !r || r.introuvable ? `GBIF ${cle} introuvable` : `GBIF ${cle} « ${r.canonicalName ?? r.scientificName ?? "?"} » ${r.rank ?? "?"} ${r.taxonomicStatus ?? "?"}${r.acceptedKey && String(r.acceptedKey) !== String(cle) ? ` → ${r.acceptedKey}` : ""}`;

/** La clé GBIF juste pour ce nom, parmi des candidates (synonymes suivis). */
export function jugerGbif(cles, lues, nom) {
  const rang = rangGbif(nom);
  const juste = cle => {
    const r = lues.get(cle);
    return !!r && !r.introuvable && r.taxonomicStatus === "ACCEPTED" && r.rank === rang && memeNom(r.canonicalName ?? "", nom);
  };
  const candidates = [];
  for (const c of cles) {
    if (!c) continue;
    candidates.push(c);
    const r = lues.get(c);
    if (r && STATUT_SYNONYME.test(r.taxonomicStatus ?? "") && r.acceptedKey) candidates.push(String(r.acceptedKey));
  }
  const justes = [...new Set(candidates.filter(juste))].sort((a, b) => Number(a) - Number(b));
  const vues = [...new Set(candidates)];
  return { retenue: justes.length === 1 ? justes[0] : "", justes, preuve: vues.map(c => decrireGbif(c, lues.get(c))).join(" ; ") };
}

// ─── Partie « identifiants » (A) ────────────────────────────────────────────

/** La correction de nom latin décidée pour une fiche (n3-corrections.tsv : « latin_name = … »). */
export function correctionsDeNom(corrections) {
  const m = new Map();
  for (const l of corrections) {
    const x = /latin_name\s*=\s*(.+)$/.exec(l["correction décidée (17.12)"] ?? "");
    if (x) m.set(l.fiche, x[1].trim());
  }
  return m;
}

export async function verifierIdentifiants({ paires, corrections }, reseau) {
  const noms = correctionsDeNom(corrections);
  const qids = paires.flatMap(p => [p["QID gardé"], p["QID absorbé"]]);
  const descriptions = await decrireQids(qids, reseau.wikidata);
  const lues = new Map();
  for (const p of paires) for (const c of [p["GBIF gardé"], p["GBIF absorbé"]]) await lireCleGbif(c, reseau.gbif, lues);

  const lignes = [];
  for (const p of paires) {
    const fiche = p["fiche gardée"];
    const corrige = noms.get(fiche);
    const nom = corrige ?? p["nom latin gardé"];
    const rangs = rangsAttendus(nom);
    const surNom = corrige ? ` (nom accepté « ${corrige} », décision de Ted ; la fiche porte « ${p["nom latin gardé"]} »)` : "";
    // Une paire que Ted a déjà tranchée (« aucune » à vérifier : le benjoin) : la fiche gardée garde ses valeurs.
    const tranchee = /^aucune\b/i.test(p["à vérifier sur Wikidata / GBIF"] ?? "") ? `décision de Ted : ${p["à vérifier sur Wikidata / GBIF"]} ; rien n'est changé ; lu : ` : "";
    const [qg, qa] = [p["QID gardé"], p["QID absorbé"]];
    if (qg !== qa) {
      const { retenu, doublons, jugements } = retenir(parNumero([qg, qa]), descriptions, nom, rangs);
      const doublon = doublons.length ? ` ; doublon Wikidata : ${doublons.join(", ")} aussi juste, le plus petit numéro gardé` : "";
      const sans = retenu || tranchee ? "" : " ; aucun des deux n'est juste : paire signalée";
      lignes.push([fiche, "wikidata_qid", qg, qa, tranchee ? qg : retenu, `${tranchee}binôme « ${nom} »${surNom} : ${dire(jugements, descriptions)}${doublon}${sans}`]);
    }
    const [gg, ga] = [p["GBIF gardé"], p["GBIF absorbé"]];
    const j = jugerGbif([...new Set([gg, ga].filter(Boolean))], lues, nom);
    const differe = gg !== ga;
    // Une seule clé, juste : rien à dire. Deux clés, ou une clé qui n'est pas acceptée pour ce nom : une ligne.
    // Une clé identique dans la paire (ce qui diffère est le QID) n'est pas réécrite : proposée et signalée.
    if (differe || j.retenue !== gg) {
      let retenue = j.retenue;
      let sans = j.retenue ? "" : j.justes.length > 1 ? " ; plusieurs clés acceptées : signalée" : " ; aucune clé acceptée pour ce nom : signalée";
      if (tranchee) {
        retenue = gg;
        sans = "";
      } else if (!differe && j.retenue) {
        retenue = "";
        sans = ` ; la clé est la même dans la paire (seul le QID différait) : proposition ${j.retenue}, signalée, Ted tranche`;
      }
      lignes.push([fiche, "gbif_id", gg, ga, retenue, `${tranchee}« ${nom} » (${rangGbif(nom)})${surNom} : ${j.preuve}${sans}`]);
    }
    if (corrige) {
      const d = retenir(parNumero([qg, qa]), descriptions, corrige, rangs);
      const appui = d.retenu ? `${portrait(d.retenu, descriptions.get(d.retenu))}` : "aucun des QID de la paire ne porte ce nom";
      lignes.push([fiche, "latin_name", p["nom latin gardé"], p["nom latin gardé"], corrige, `décision de Ted (n3-corrections.tsv) ; ${appui}`]);
    }
  }
  return lignes;
}

// ─── Partie « corrections » (B) ─────────────────────────────────────────────

/**
 * Les questions que pose n3-corrections.tsv, une par champ. Chaque fiche de l'annexe y figure
 * (un test veille). `chercher` : le nom dont on cherche le QID par P225 ; `qid` : un QID à juger.
 */
export const QUESTIONS_CORRECTIONS = [
  { fiche: "690128", champ: "latin_name", actuel: "Piper nigrum", nom: "Xylopia aethiopica", action: "écrire" },
  { fiche: "690128", champ: "wikidata_qid", actuel: "Q43084", chercher: "Xylopia aethiopica", action: "écrire", aussi: ["Q43084"] },
  { fiche: "690128", champ: "plant_molecules", actuel: "360 couples (copie du 14.12)", vers: "E15", qid: "Q43084", nom: "Piper nigrum", action: "déplacer" },
  { fiche: "660880", champ: "wikidata_qid", actuel: "Q156537", partage: "Q156537", genre: "Dracaena", action: "écrire" },
  { fiche: "1800014", champ: "wikidata_qid", actuel: "Q156537", partage: "Q156537", genre: "Gossypium", action: "écrire" },
  { fiche: "660091", champ: "name", actuel: "Silphion (Silphium sp.)", valeur: "Silphium perfoliatum (cup plant)", action: "écrire" },
  { fiche: "660091", champ: "latin_name", actuel: "(non relevée)", qid: "Q1267255", nom: "Silphium perfoliatum", action: "écrire" },
  { fiche: "660091", champ: "wikidata_qid", actuel: "Q1267255", qid: "Q1267255", nom: "Silphium perfoliatum", action: "garder" },
  { fiche: "660091", champ: "notes", actuel: "(non relevée)", action: "retirer les mentions" },
  { fiche: "660091", champ: "plante_rattachements", actuel: "(non relevée)", action: "aucun rattachement" },
  { fiche: "420001", champ: "name", actuel: "Bigaradier", action: "proposer" },
  { fiche: "2100136", champ: "latin_name", actuel: "Cajanus indicus", valeur: "Cajanus cajan", action: "voir n3-identifiants" },
];

export async function verifierCorrections(_annexe, reseau) {
  const Q = QUESTIONS_CORRECTIONS;
  const aChercher = [...new Set(Q.flatMap(x => [x.chercher, x.genre, x.nom].filter(Boolean)))];
  const trouves = await chercherParNom(aChercher, reseau.wikidata);
  const qids = [...Q.flatMap(x => [x.qid, x.partage, ...(x.aussi ?? [])]), ...[...trouves.values()].flat()].filter(Boolean);
  const d = await decrireQids(qids, reseau.wikidata);
  const lignes = [];
  for (const x of Q) {
    const ligne = (retenue, preuve, action = x.action) => lignes.push([x.fiche, x.champ, x.actuel, retenue, action, preuve]);
    if (x.champ === "latin_name" && x.action === "écrire" && !x.qid) {
      const r = retenir(trouves.get(x.nom) ?? [], d, x.nom, rangsAttendus(x.nom));
      ligne(r.retenu ? x.nom : "", r.retenu ? `décision de Ted ; ${portrait(r.retenu, d.get(r.retenu))}` : `aucun taxon de plante ne porte « ${x.nom} » : signalée`);
    } else if (x.chercher) {
      const r = retenir(trouves.get(x.chercher) ?? [], d, x.chercher, rangsAttendus(x.chercher));
      const avant = (x.aussi ?? []).map(q => `actuel : ${portrait(q, d.get(q))}`).join(" ; ");
      ligne(r.retenu, `${avant} ; P225 « ${x.chercher} » : ${r.jugements.length ? dire(r.jugements, d) : "aucun élément"}${r.doublons.length ? ` ; doublon : ${r.doublons.join(", ")}` : ""}`);
    } else if (x.action === "déplacer") {
      const ok = jugerQid(d.get(x.qid), x.nom, RANGS_ESPECE).ok;
      ligne(x.vers, `${portrait(x.qid, d.get(x.qid))}${ok ? ` : la composition de ${x.nom}, espèce ${x.vers}` : " : ce n'est pas l'espèce attendue, signalé"} ; couples dont la source ou les notes disent « Piper nigrum », « Q43084 » ou « LOTUS », vers ${x.vers}`);
    } else if (x.partage) {
      // Le QID partagé : gardé par la fiche dont il porte le genre ; sinon chacune reçoit le QID de son genre.
      const p = d.get(x.partage);
      const sien = jugerQid(p, x.genre, [RANG.genre]).ok;
      const r = retenir(trouves.get(x.genre) ?? [], d, x.genre, [RANG.genre]);
      const autres = (trouves.get(x.genre) ?? []).filter(q => q !== r.retenu);
      const homonymes = autres.length ? ` ; écarté : ${autres.map(q => `${portrait(q, d.get(q))} (${jugerQid(d.get(q), x.genre, [RANG.genre]).pourquoi})`).join(" ; ")}` : "";
      if (sien) ligne(x.partage, `${portrait(x.partage, d.get(x.partage))} : le genre de la fiche, gardé`, "garder");
      else ligne(r.retenu, `${portrait(x.partage, d.get(x.partage))} : ni Dracaena ni Gossypium, retiré ; genre « ${x.genre} » : ${r.retenu ? portrait(r.retenu, d.get(r.retenu)) : "aucun genre de plante"}${homonymes}`);
    } else if (x.qid) {
      const ok = jugerQid(d.get(x.qid), x.nom, RANGS_ESPECE).ok;
      ligne(ok ? (x.champ === "wikidata_qid" ? x.qid : x.nom) : "", `${portrait(x.qid, d.get(x.qid))}${ok ? "" : " : n'est pas le taxon attendu, signalé"}`);
    } else if (x.action === "écrire") {
      ligne(x.valeur, "décision de Ted (17.12)");
    } else if (x.action === "retirer les mentions") {
      ligne("", "décision de Ted : retirer toute mention du silphion antique (la fiche du silphion antique reste 480023) ; les phrases visées sont listées par n3-corrections --liste");
    } else if (x.action === "aucun rattachement") {
      ligne("", "décision de Ted : la fiche n'est rattachée à rien ; un rattachement existant est signalé");
    } else if (x.action === "proposer") {
      ligne("", "décision de Ted : proposer un nom de matière d'après la composition (n3-corrections --liste) ; aucune écriture");
    } else {
      ligne(x.valeur ?? "", "correction écrite par n3-identifiants (paire 2100136 / 2100178)");
    }
  }
  return lignes;
}

// ─── Partie « restes » (D) ──────────────────────────────────────────────────

export const QUESTIONS_RESTES = [
  { ligne: "plants 1860004", qid: "Q165145" },
  { ligne: "plants 480024", qid: "Q165137" },
  { ligne: "plants 750005", qid: "Q165137" },
  { ligne: "plants 3000003 (E02)", chercher: "Rosa × damascena" },
  { ligne: "plants E42, E61, E124", genres: { E42: "Bursera", E61: "Copaifera", E124: "Protium" } },
  { ligne: "plants E151", chercher: "Vachellia farnesiana", relation: "Q932729" },
  { ligne: "plants 330001 (Cannabis)", candidats: ["Q41572249", "Q26726"], nom: "Cannabis sativa" },
];

/** Les liens directs entre deux éléments (synonyme, basionyme…), avec le libellé de la propriété. */
export function requeteRelation(a, b) {
  return `SELECT ?de ?propriete ?libelle WHERE {
  VALUES (?de ?vers) { (wd:${a} wd:${b}) (wd:${b} wd:${a}) }
  ?de ?direct ?vers .
  ?propriete wikibase:directClaim ?direct .
  OPTIONAL { ?propriete rdfs:label ?libelle FILTER(LANG(?libelle) = "en") }
}
ORDER BY ?de ?propriete`;
}

/** Le basionyme (P566) de chaque élément, et son nom de taxon. */
export function requeteBasionymes(qids) {
  return `SELECT ?item ?basionyme ?nom WHERE {
  VALUES ?item { ${parNumero(qids).map(q => `wd:${q}`).join(" ")} }
  ?item wdt:P566 ?basionyme .
  OPTIONAL { ?basionyme wdt:P225 ?nom }
}
ORDER BY ?item ?basionyme`;
}

export async function verifierRestes({ restes }, reseau) {
  const R = QUESTIONS_RESTES;
  const noms = [...new Set(R.flatMap(x => [x.chercher, ...Object.values(x.genres ?? {})].filter(Boolean)))];
  const trouves = await chercherParNom(noms, reseau.wikidata);
  const qids = [...R.flatMap(x => [x.qid, x.relation, ...(x.candidats ?? [])]), ...[...trouves.values()].flat()].filter(Boolean);
  const d = await decrireQids(qids, reseau.wikidata);
  const natures = lireNaturesVersionnees();
  const lignes = [];
  for (const l of restes) {
    const cle = l["fiche ou ligne"];
    const x = R.find(r => r.ligne === cle);
    const sortie = (retenue, preuve) => lignes.push([cle, l.champ, l["valeur actuelle"], retenue, l.action, preuve]);
    if (cle.startsWith("cibles ")) {
      const q = cle.slice("cibles ".length).trim();
      const n = natures.get(q);
      const quoi = !n ? "absent de n3-qid-natures.tsv" : n.existe.startsWith("non") ? "absent de Wikidata" : `${n.libelle || "sans libellé"} ; ${n.taxon ? `taxon du règne ${n.regne}` : n.nature || "pas un taxon"}`;
      sortie("", `n3-qid-natures.tsv : ${q} = ${quoi}${n && !n.plante ? " : pas une plante" : ""} ; cible vidée dans n2-lotus-cibles.tsv, après contrôle des lectures sur la base (n3-restes)`);
      continue;
    }
    if (!x) {
      sortie("", "ligne sans question de vérification : signalée");
      continue;
    }
    if (x.qid) {
      sortie("", `${portrait(x.qid, d.get(x.qid))} : vidé`);
    } else if (x.genres) {
      const morceaux = Object.entries(x.genres).map(([k, g]) => {
        const r = retenir(trouves.get(g) ?? [], d, g, [RANG.genre]);
        return { k, g, r };
      });
      sortie(
        morceaux.map(m => `${m.k} ${m.r.retenu || "?"}`).join(" ; "),
        `proposition, sans écriture : ${morceaux.map(m => `${m.k} → genre « ${m.g} » : ${m.r.retenu ? portrait(m.r.retenu, d.get(m.r.retenu)) : "aucun genre de plante"}`).join(" ; ")}`
      );
    } else if (x.relation) {
      const r = retenir(trouves.get(x.chercher) ?? [], d, x.chercher, RANGS_ESPECE);
      let liens = "";
      let basionymes = "";
      if (r.retenu) {
        const b = await reseau.wikidata(requeteRelation(r.retenu, x.relation));
        liens = b.map(v => `${valeur(v, "de").replace(ENTITE, "")} ${valeur(v, "propriete").replace(ENTITE, "")} (${valeur(v, "libelle")})`).join(" ; ");
        const bas = await reseau.wikidata(requeteBasionymes([r.retenu, x.relation]));
        basionymes = bas.map(v => `${valeur(v, "item").replace(ENTITE, "")} a pour basionyme (P566) ${valeur(v, "basionyme").replace(ENTITE, "")} « ${valeur(v, "nom")} »`).join(" ; ");
      }
      sortie(
        r.retenu,
        `proposition, sans écriture : P225 « ${x.chercher} » : ${r.retenu ? portrait(r.retenu, d.get(r.retenu)) : "aucun"} ; ${portrait(x.relation, d.get(x.relation))} ; liens entre eux : ${liens || "aucun"}${basionymes ? ` ; ${basionymes}` : ""}`
      );
    } else if (x.chercher) {
      const r = retenir(trouves.get(x.chercher) ?? [], d, x.chercher, RANGS_ESPECE);
      sortie(r.retenu, `P225 « ${x.chercher} » : ${r.jugements.length ? dire(r.jugements, d) : "aucun élément"}${r.doublons.length ? ` ; doublon : ${r.doublons.join(", ")}` : ""}${r.retenu ? "" : " : signalée"}`);
    } else if (x.candidats) {
      const r = retenir(parNumero(x.candidats), d, x.nom, RANGS_ESPECE);
      sortie(r.retenu, `binôme « ${x.nom} » : ${dire(r.jugements, d)}${r.retenu ? "" : " : aucun juste, signalée"}`);
    }
  }
  return lignes;
}

// ─── Partie « produits » (B5) ───────────────────────────────────────────────

const PRODUIT = /\b(oils?|absolutes?|resins?|balsams?|concretes?|resinoids?|tinctures?|gums?|extracts?|incense|hydrosols?|essential|attar|otto|wood)\b/i;
const PAS_PRODUIT = /smell|note|aroma|odou?r/i;

export function requeteProduits(qids) {
  return `SELECT ?espece ?produit ?relation (SAMPLE(?fr) AS ?libfr) (SAMPLE(?en) AS ?liben) (GROUP_CONCAT(DISTINCT ?classe; separator="|") AS ?classes) WHERE {
  VALUES ?espece { ${qids.map(q => `wd:${q}`).join(" ")} }
  { ?produit wdt:P1582 ?espece . BIND("P1582" AS ?relation) } UNION { ?produit wdt:P186 ?espece . BIND("P186" AS ?relation) } UNION { ?espece wdt:P1672 ?produit . BIND("P1672" AS ?relation) }
  OPTIONAL { ?produit rdfs:label ?fr FILTER(LANG(?fr) = "fr") }
  OPTIONAL { ?produit rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?produit wdt:P31|wdt:P279 ?c . ?c rdfs:label ?classe FILTER(LANG(?classe) = "en") }
}
GROUP BY ?espece ?produit ?relation
ORDER BY ?espece ?produit ?relation`;
}

/** Les matières rattachées (matiere_de) des annexes N2 et N3, et le QID de leur espèce. */
export function matieresRattachees({ rattachements, verifies, cibles, restes }) {
  const especeParFiche = new Map();
  for (const c of cibles) if (c["fiche cible"] && !/^E\d/.test(c["fiche cible"])) especeParFiche.set(c["fiche cible"], [...(especeParFiche.get(c["fiche cible"]) ?? []), c.QID]);
  const vues = new Set();
  const sortie = [];
  for (const r of rattachements) {
    if (r.type !== "matiere_de" || vues.has(r.plante)) continue;
    vues.add(r.plante);
    const e = r["fiche d'espèce"];
    let qid = "";
    if (/^E\d+$/.test(e)) {
      const v = verifies.get(e);
      qid = v?.verdict === "ok" ? v.qid : (restes.get(e) ?? "");
    } else qid = (especeParFiche.get(e) ?? []).length === 1 ? especeParFiche.get(e)[0] : "";
    sortie.push({ matiere: r.plante, nom: r.nom, espece: e, qid });
  }
  return sortie;
}

export async function verifierProduits(annexes, reseau) {
  const matieres = matieresRattachees(annexes);
  const qids = parNumero(matieres.map(m => m.qid));
  const parEspece = new Map();
  for (let i = 0; i < qids.length; i += 60) {
    for (const b of await reseau.wikidata(requeteProduits(qids.slice(i, i + 60)))) {
      const classes = valeur(b, "classes").split("|").filter(Boolean).sort();
      const libelle = valeur(b, "libfr") || valeur(b, "liben");
      const texte = `${valeur(b, "liben")} ${classes.join(" ")}`;
      if (!PRODUIT.test(texte) || PAS_PRODUIT.test(texte)) continue;
      const e = valeur(b, "espece").replace(ENTITE, "");
      const p = valeur(b, "produit").replace(ENTITE, "");
      const liste = parEspece.get(e) ?? new Map();
      const deja = liste.get(p);
      liste.set(p, { produit: p, libelle, classes: classes.join(", "), relations: [...new Set([...(deja?.relations ?? []), valeur(b, "relation")])].sort() });
      parEspece.set(e, liste);
    }
  }
  const lignes = [];
  for (const m of matieres) {
    const produits = [...(parEspece.get(m.qid)?.values() ?? [])].sort((a, b) => numero(a.produit) - numero(b.produit));
    if (!m.qid) lignes.push([m.matiere, m.nom, m.espece, "", "", "", "", "espèce sans QID vérifié : rien à chercher"]);
    else if (!produits.length) lignes.push([m.matiere, m.nom, m.espece, m.qid, "", "", "", "aucun produit sur Wikidata"]);
    else for (const p of produits) lignes.push([m.matiere, m.nom, m.espece, m.qid, p.produit, p.libelle, p.classes, p.relations.join(", ")]);
  }
  return lignes;
}

// ─── Partie « molecules » (C) ───────────────────────────────────────────────

export const PROPRIETES_PUBCHEM = "Title,MolecularFormula,MolecularWeight,ExactMass,InChI,InChIKey,SMILES,IUPACName";
/** Champ de molecules → propriété de PubChem (molecularWeight : un entier dans la base). */
export const CHAMPS_STRUCTURE = [
  ["pubchem_cid", "CID"],
  ["inchi_key", "InChIKey"],
  ["inchi", "InChI"],
  ["smiles", "SMILES"],
  ["formula", "MolecularFormula"],
  ["chemicalFormula", "MolecularFormula"],
  ["molecularWeight", "MolecularWeight"],
  ["exact_mass", "ExactMass"],
  ["iupac_name", "IUPACName"],
];
const CAS = /^\d{2,7}-\d{2}-\d$/;

const cidsDe = r => r?.IdentifierList?.CID ?? [];
const proprietesDe = r => r?.PropertyTable?.Properties?.[0] ?? null;
const synonymesDe = r => r?.InformationList?.Information?.[0]?.Synonym ?? [];

/** La valeur de PubChem pour un champ, telle que la base l'écrit. */
export function valeurPubchem(champ, p) {
  const v = p?.[CHAMPS_STRUCTURE.find(c => c[0] === champ)[1]];
  if (v === undefined || v === null || v === "") return "";
  if (champ === "molecularWeight") return String(Math.round(Number(v)));
  if (champ === "exact_mass") return Number(v).toFixed(6);
  return String(v);
}

/** Un nom de la base écrit comme PubChem le cherche : lettres grecques en toutes lettres, sans accents. */
export function nomPourPubchem(nom) {
  const grec = { α: "alpha", β: "beta", γ: "gamma", δ: "delta" };
  return String(nom ?? "")
    .replace(/[αβγδ]/g, c => grec[c])
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

async function proprietes(cid, pubchem) {
  return proprietesDe(await pubchem(`compound/cid/${cid}/property/${PROPRIETES_PUBCHEM}/JSON`));
}

export async function verifierMolecules({ molecules }, reseau) {
  const lignes = [];
  const titre = async cid => (cid ? ((await proprietes(cid, reseau.pubchem))?.Title ?? "?") : "");
  for (const m of molecules) {
    const id = m["molécule"];
    const cas = m.CAS;
    const ligne = (champ, actuel, pubchem, verdict, preuve) => lignes.push([id, m.nom, cas, champ, actuel, pubchem, verdict, preuve]);
    const decision = m["décision"] ?? "";
    // L'identité de la structure actuelle (CID, ou InChIKey sans CID).
    let actuelle = "";
    if (m["CID actuel"]) actuelle = `le CID actuel ${m["CID actuel"]} est « ${await titre(m["CID actuel"])} »`;
    else if (m["InChIKey actuel"]) {
      const cids = cidsDe(await reseau.pubchem(`compound/inchikey/${m["InChIKey actuel"]}/cids/JSON`));
      actuelle = cids.length ? `l'InChIKey actuelle est celle du CID ${cids.join(", ")} « ${await titre(cids[0])} »` : "l'InChIKey actuelle est inconnue de PubChem";
    }
    if (/vers les matières/.test(decision)) {
      ligne("(fiche)", "", "", "vers les matières", `${actuelle ? `${actuelle} ; ` : ""}décision de Ted : ${decision} ; le moteur ne reporte pas d'une table vers une autre : laissée et signalée`);
      continue;
    }
    if (!CAS.test(cas)) {
      ligne("(fiche)", "", "", "à trancher", `pas de numéro CAS : ${actuelle || "rien à chercher"}`);
      continue;
    }
    const cids = cidsDe(await reseau.pubchem(`compound/name/${cas}/cids/JSON`));
    let retenu = null;
    let preuve = "";
    if (cids.length !== 1) preuve = cids.length ? `CAS ${cas} : ${cids.length} CID (${cids.join(", ")}) : à trancher` : `CAS ${cas} inconnu de PubChem : à trancher`;
    else {
      const syn = synonymesDe(await reseau.pubchem(`compound/cid/${cids[0]}/synonyms/JSON`));
      const p = await proprietes(cids[0], reseau.pubchem);
      if (!syn.includes(cas)) preuve = `CAS ${cas} → CID ${cids[0]}, mais ce CAS n'est pas parmi ses synonymes : à trancher`;
      else {
        retenu = { CID: cids[0], ...p };
        preuve = `CAS ${cas} → CID ${cids[0]} « ${p?.Title ?? "?"} » (CAS parmi ses synonymes)`;
        // Ted a décidé par le CAS (« corriger par PubChem (CAS … ») : le CAS tranche. Sinon (« vérifier »),
        // le nom doit désigner le même composé que le CAS ; s'il en désigne un autre, l'un des deux est faux.
        if (!/corriger par PubChem \(CAS/.test(decision)) {
          const nom = nomPourPubchem(m.nom);
          const parNom = cidsDe(await reseau.pubchem(`compound/name/${encodeURIComponent(nom)}/cids/JSON`));
          if (parNom.length && !parNom.includes(cids[0])) {
            preuve += ` ; mais le nom « ${nom} » → CID ${parNom.join(", ")} « ${await titre(parNom[0])} » : le CAS (et la structure) ou le nom est faux : à trancher`;
            retenu = null;
          } else preuve += parNom.length ? ` ; le nom « ${nom} » désigne le même CID` : ` ; le nom « ${nom} » est inconnu de PubChem`;
        }
      }
    }
    if (!retenu) {
      ligne("(fiche)", "", "", "à trancher", `${preuve}${actuelle ? ` ; ${actuelle}` : ""}`);
      continue;
    }
    const juste = String(retenu.CID) === String(m["CID actuel"]) && retenu.InChIKey === m["InChIKey actuel"];
    const dit = `${preuve}${actuelle ? ` ; ${actuelle}` : ""}`;
    for (const [champ] of CHAMPS_STRUCTURE) {
      const actuel = champ === "pubchem_cid" ? m["CID actuel"] || "(non relevée)" : champ === "inchi_key" ? m["InChIKey actuel"] || "(non relevée)" : "(non relevée)";
      ligne(champ, actuel, valeurPubchem(champ, retenu), juste ? "laisser" : "corriger", juste ? `${dit} : la structure est juste` : dit);
    }
  }
  return lignes;
}

// ─── Annexes, fichiers versionnés ───────────────────────────────────────────

// ─── Partie « n3e » (lot N3e : les restes du lot N3b) ───────────────────────

/**
 * Chaque QID que n3e-decisions.tsv fait écrire ou garder : juste s'il est un taxon de plante dont
 * le P225 est le nom attendu, au rang attendu (genre pour un nom d'un mot, sinon espèce) ; et la
 * structure du CID que Ted a choisi pour l'épi-β-santalène (le CAS de la fiche est vidé).
 */
export async function verifierN3e({ n3e }, reseau) {
  const lignes = [];
  const avecQid = n3e.filter(d => QID.test(d.QID ?? ""));
  const descriptions = await decrireQids(avecQid.map(d => d.QID), reseau.wikidata);
  for (const d of avecQid) {
    const nom = d["nom attendu"];
    const description = descriptions.get(d.QID);
    const j = nom ? jugerQid(description, nom, rangsAttendus(nom)) : { ok: false, pourquoi: "aucun nom attendu dans n3e-decisions.tsv" };
    lignes.push([d.etape, d.fiche, d.QID, "wikidata_qid", d.QID, j.ok ? "ok" : "écart", `${portrait(d.QID, description)}${j.ok ? ` : juste pour « ${nom} »` : ` : ${j.pourquoi}`}`]);
  }
  for (const d of n3e.filter(x => /^CID \d+$/.test(x.valeur ?? ""))) {
    const cid = d.valeur.slice(4);
    const p = await proprietes(cid, reseau.pubchem);
    for (const [champ] of CHAMPS_STRUCTURE) {
      lignes.push([d.etape, d.fiche, `CID ${cid}`, champ, p ? valeurPubchem(champ, { CID: Number(cid), ...p }) : "", p ? "écrire" : "introuvable", p ? `PubChem CID ${cid} « ${p.Title ?? "?"} »` : `CID ${cid} absent de PubChem`]);
    }
    lignes.push([d.etape, d.fiche, `CID ${cid}`, "cas_number", "", "vider", "décision de Ted (19.12) : le CAS de la fiche n'est pas celui de cette structure"]);
  }
  return lignes;
}

// ─── Partie « categories » (lot N3d : C4 et C6) ─────────────────────────────

export const C4 = "nom latin rempli avec un nom français";
export const C6 = "fiche nommée par un identifiant Wikidata";
const minusculeInitiale = s => s.charAt(0).toLowerCase() + s.slice(1);

/** Les éléments dont un libellé, un alias ou un nom vernaculaire (P1843) français est l'un de ces noms. */
export function requeteNomsFrancais(noms) {
  const variantes = [...new Set(noms.flatMap(n => [n, minusculeInitiale(n)]))].sort();
  return `SELECT ?nom ?item ?p225 WHERE {
  VALUES ?nom { ${variantes.map(n => `${JSON.stringify(n)}@fr`).join(" ")} }
  { ?item rdfs:label ?nom } UNION { ?item skos:altLabel ?nom } UNION { ?item wdt:P1843 ?nom }
  ?item wdt:P225 ?p225 .
}
ORDER BY ?nom ?item`;
}

/** Les libellés français et anglais de quelques éléments. */
export function requeteLibelles(qids) {
  return `SELECT ?item ?fr ?en WHERE {
  VALUES ?item { ${parNumero(qids).map(q => `wd:${q}`).join(" ")} }
  OPTIONAL { ?item rdfs:label ?fr . FILTER(LANG(?fr) = "fr") }
  OPTIONAL { ?item rdfs:label ?en . FILTER(LANG(?en) = "en") }
}
ORDER BY ?item`;
}

/**
 * C4 : pour chaque fiche dont le nom latin est un nom français, les taxons de Wikidata qui portent
 * ce nom (libellé, alias ou P1843, en français ; l'initiale en minuscule essayée aussi). Le binôme
 * est retenu si un seul taxon de plante, de rang espèce (ou nothoespèce), répond ; sinon la fiche
 * est signalée, avec les réponses. C6 : le libellé français, ou à défaut anglais, de l'élément
 * dont le QID nomme la fiche ; sans libellé, la fiche est à masquer.
 */
export async function verifierCategories({ categories }, reseau) {
  const lignes = [];
  const c4 = categories.filter(c => c["problème"] === C4);
  const noms = [...new Set(c4.map(c => propre(c.nom)).filter(Boolean))];
  const parNom = new Map(noms.map(n => [n, new Set()]));
  if (noms.length) {
    for (const b of await reseau.wikidata(requeteNomsFrancais(noms))) {
      const q = valeur(b, "item").replace(ENTITE, "");
      const lu = valeur(b, "nom");
      for (const n of noms) if (n === lu || minusculeInitiale(n) === lu) parNom.get(n).add(q);
    }
  }
  const tous = [...new Set([...parNom.values()].flatMap(s => [...s]))];
  const descriptions = await decrireQids(tous, reseau.wikidata);
  for (const c of c4) {
    const nom = propre(c.nom);
    const qids = parNumero([...(parNom.get(nom) ?? [])]);
    const especes = qids.filter(q => {
      const d = descriptions.get(q);
      return d?.existe === "oui" && d.taxon && d.plante && d.rangs.some(r => RANGS_ESPECE.includes(r));
    });
    const dits = qids.map(q => portrait(q, descriptions.get(q))).join(" ; ");
    const binomes = [...new Set(especes.map(q => descriptions.get(q).noms[0]))];
    if (especes.length === 1 && binomes.length === 1) {
      lignes.push(["C4", c.id, nom, "latin_name", c["nom latin"], binomes[0], "écrire", `« ${nom} » (fr) : ${dits}`]);
    } else {
      const pourquoi = !qids.length ? `aucun taxon de Wikidata ne porte le nom français « ${nom} »` : especes.length ? `${especes.length} taxons de rang espèce : ${dits}` : `aucune réponse de rang espèce : ${dits}`;
      lignes.push(["C4", c.id, nom, "latin_name", c["nom latin"], "", "signaler", pourquoi]);
    }
  }
  const c6 = categories.filter(c => c["problème"] === C6);
  const qids6 = c6.map(c => propre(c.nom)).filter(q => QID.test(q));
  const libelles = new Map();
  if (qids6.length) {
    for (const b of await reseau.wikidata(requeteLibelles(qids6))) {
      const q = valeur(b, "item").replace(ENTITE, "");
      if (!libelles.has(q)) libelles.set(q, { fr: valeur(b, "fr"), en: valeur(b, "en") });
    }
  }
  const descriptions6 = await decrireQids(qids6, reseau.wikidata);
  for (const c of c6) {
    const q = propre(c.nom);
    const l = libelles.get(q) ?? { fr: "", en: "" };
    const libelle = propre(l.fr || l.en);
    const preuve = `${portrait(q, descriptions6.get(q))}${l.fr ? " ; libellé français" : l.en ? " ; pas de libellé français, libellé anglais" : " ; ni libellé français ni anglais"}`;
    lignes.push(["C6", c.id, q, "name", q, libelle, libelle ? "écrire" : "masquer", preuve]);
  }
  return lignes;
}

const DOSSIER_N2 = new URL("./n2/", import.meta.url);

/** Un fichier des lots N3c à N3e (absent : aucune ligne, pour que les parties du lot N3b se vérifient seules). */
function lireSiPresent(nom, dossier) {
  try {
    return lireTsvN3(nom, dossier);
  } catch {
    return [];
  }
}

export function lireAnnexes(dossier = DOSSIER_N3) {
  const lireN2 = f => lireTsvN3(f, DOSSIER_N2);
  const verifies = new Map(lireTsvN3("n3-qid-verifies.tsv", dossier).map(l => [l["clé"], { qid: l["QID retenu"], verdict: l.verdict }]));
  let restes = new Map();
  try {
    const e02 = lireTsvN3(PARTIES.restes.fichier, dossier).find(l => l["fiche ou ligne"] === "plants 3000003 (E02)");
    if (e02?.["valeur retenue"]) restes = new Map([["E02", e02["valeur retenue"]]]);
  } catch {
    /* pas encore écrit */
  }
  return {
    paires: lireTsvN3("n3-identifiants-differents.tsv", dossier),
    corrections: lireTsvN3("n3-corrections.tsv", dossier),
    restes: lireTsvN3("n3-restes.tsv", dossier),
    molecules: lireTsvN3("n3-molecules.tsv", dossier),
    rattachements: [...lireN2("n2-plantes-rattachements.tsv"), ...lireTsvN3("n3-rattachements.tsv", dossier)],
    cibles: lireN2("n2-lotus-cibles.tsv"),
    verifies,
    restesVerifies: restes,
    n3e: lireSiPresent("n3e-decisions.tsv", dossier),
    categories: lireSiPresent("C-categories.tsv", dossier),
  };
}

const VERIFIER = {
  identifiants: verifierIdentifiants,
  corrections: verifierCorrections,
  restes: verifierRestes,
  produits: (a, r) => verifierProduits({ ...a, restes: a.restesVerifies }, r),
  molecules: verifierMolecules,
  n3e: verifierN3e,
  categories: verifierCategories,
};

export function enTsv(partie, lignes) {
  return `${[PARTIES[partie].colonnes.join("\t"), ...lignes.map(l => l.map(propre).join("\t"))].join("\n")}\n`;
}

/** Vérifie une partie : rend ses lignes (tableaux, dans l'ordre des colonnes). */
export async function verifier(partie, { reseau = reseauReel(), annexes = lireAnnexes() } = {}) {
  if (!VERIFIER[partie]) throw new Error(`partie inconnue : ${partie} (${Object.keys(PARTIES).join(", ")})`);
  return VERIFIER[partie](annexes, reseau);
}

/** Le fichier versionné d'une partie, tel quel ("" s'il manque). */
export function lireVersionne(partie, dossier = DOSSIER_N3) {
  try {
    return readFileSync(new URL(PARTIES[partie].fichier, dossier), "utf8");
  } catch {
    return "";
  }
}

/** Les lignes qui diffèrent entre le résultat du jour et le fichier versionné. */
export function comparer(partie, lignes, versionne) {
  const a = enTsv(partie, lignes).split("\n");
  const b = versionne.replace(/\r/g, "").split("\n");
  const ecarts = [];
  for (const l of a) if (l && !b.includes(l)) ecarts.push(`+ ${l}`);
  for (const l of b) if (l && !a.includes(l)) ecarts.push(`- ${l}`);
  return ecarts;
}

lancer(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const partieArg = argv.find(a => a.startsWith("--partie="))?.slice("--partie=".length);
  const inconnues = argv.filter(a => !["--ecrire", "--json", "--liste"].includes(a) && !a.startsWith("--partie="));
  if (inconnues.length || (partieArg && !PARTIES[partieArg])) {
    console.error(`Options inconnues : ${[...inconnues, partieArg && !PARTIES[partieArg] ? `--partie=${partieArg}` : ""].filter(Boolean).join(" ")} (parties : ${Object.keys(PARTIES).join(", ")})`);
    return 2;
  }
  const parties = partieArg ? [partieArg] : Object.keys(PARTIES);
  const reseau = reseauReel();
  let different = false;
  for (const partie of parties) {
    const lignes = await verifier(partie, { reseau, annexes: lireAnnexes() });
    if (argv.includes("--ecrire")) {
      writeFileSync(new URL(PARTIES[partie].fichier, DOSSIER_N3), enTsv(partie, lignes));
      console.log(`=== ${partie} : ${lignes.length} lignes écrites dans deploy/nettoyage/n3/${PARTIES[partie].fichier}`);
      continue;
    }
    const ecarts = comparer(partie, lignes, lireVersionne(partie));
    if (argv.includes("--json")) console.log(JSON.stringify({ partie, lignes, ecarts }, null, 2));
    else console.log(`=== ${partie} (${PARTIES[partie].fichier}) : ${ecarts.length ? `DIFFÉRENT du fichier versionné (${ecarts.length}) :\n${ecarts.map(e => `  ${e}`).join("\n")}` : "identique au fichier versionné. Rien n'a été écrit."}`);
    if (ecarts.length) different = true;
  }
  return different ? 3 : 0;
});
