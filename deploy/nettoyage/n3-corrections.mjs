#!/usr/bin/env node
/**
 * Lot N3b, B : les corrections de fiches connues (annexe n3-corrections.tsv).
 *
 *   node deploy/nettoyage/n3-corrections.mjs [--liste|--appliquer] [--json]
 *
 * Lit deploy/nettoyage/n3/n3-corrections-verifiees.tsv (écrit par n3b-verifier.mjs
 * --partie=corrections, d'après Wikidata) : une ligne par champ, avec son action.
 * - « écrire » : la valeur retenue est écrite si la fiche porte encore la valeur actuelle relevée
 *   (ou si rien n'a été relevé) ; une autre valeur est signalée. Un QID n'est jamais écrit sur une
 *   matière rattachée (plante_rattachements, matiere_de : règle du lot N3a), ni sur une fiche quand
 *   une autre porte déjà ce QID (690128 : E155 porte Q2717116 depuis le lot N3a) ;
 * - « garder » : la fiche doit porter la valeur retenue ; sinon signalée ;
 * - « déplacer » (690128, Xylopia) : les couples plante–molécule dont la source ou les notes disent
 *   « Piper nigrum », « Q43084 » ou « LOTUS » vont à la fiche d'espèce du poivre noir (E15) ; les
 *   autres restent. Le moteur des fusions (fusionner.mjs, deplacerLignes) déplace chaque couple,
 *   ses sources (molecule_plant_sources) et ses liens de la littérature ; un couple qui existe déjà
 *   sur l'espèce y reste, complété des champs vides, et le déplacé est archivé puis retiré.
 *   --liste donne le détail par source : c'est Ted qui tranche avant --appliquer ;
 * - « retirer les mentions » (660091, silphion) : les phrases des notes qui parlent du silphion
 *   antique sont retirées ; celles des autres champs de texte sont signalées, pas retirées ;
 * - « aucun rattachement » : un rattachement de la fiche est signalé ;
 * - « proposer » (420001, bigaradier) : un nom de matière d'après la composition, sans écriture ;
 * - « voir n3-identifiants » : écrit par n3-identifiants.
 * Chaque ligne écrite est archivée d'abord (archive_valeurs, origine « nettoyage-N3 »). Relancé,
 * il ne fait rien de plus.
 */
import { enTransaction, lancer, ouvrir } from "./commun.mjs";
import { deplacerLignes } from "./fusionner.mjs";
import { lireOptionsN2, resoudre } from "./n2-commun.mjs";
import { ORIGINE_N3, colonnesDe, compter, ecrireChamps, egales, especeDeMatiere, lireFichierN3, lireFiche, lirePlante, relevee, vide } from "./n3b-commun.mjs";

export const FICHIER = "n3-corrections-verifiees.tsv";
const CHAMPS_ECRITS = ["name", "latin_name", "wikidata_qid"];
const ETATS = ["à écrire", "écrite", "déjà", "signalée", "proposée", "renvoyée"];

/** Un couple de poivre noir : sa source ou ses notes disent Piper nigrum, Q43084 ou LOTUS. */
export const POIVRE_NOIR = /piper\s+nigrum|\bQ43084\b|\bLOTUS\b/i;
/** Une phrase qui parle du silphion antique. */
export const SILPHION_ANTIQUE = /silphion|cyr[éè]n|laserpic|antiqu|ancient|extinct|[ée]teinte?\b|disparue?\b|l[ée]gendaire|legendary/i;

export function lireDecisions() {
  return lireFichierN3(FICHIER, "corrections");
}

const montrer = v => (vide(v) ? "(vide)" : String(v));
const enListe = n => Array(n).fill("?").join(", ");
const pourcent = c => {
  for (const k of ["percentage", "percentage_typical"]) if (c[k] !== null && c[k] !== undefined) return Number(c[k]);
  if (c.percentage_min !== null && c.percentage_max !== null && c.percentage_min !== undefined) return (Number(c.percentage_min) + Number(c.percentage_max)) / 2;
  return null;
};

/** Retire les phrases visées d'un texte, paragraphe par paragraphe : { texte, retirees }. */
export function retirerPhrases(texte, motif) {
  if (vide(texte)) return { texte, retirees: [] };
  const retirees = [];
  const paragraphes = String(texte)
    .split(/\n/)
    .map(p => {
      const phrases = p.split(/(?<=[.!?…])\s+/);
      const gardees = phrases.filter(s => {
        if (motif.test(s)) {
          retirees.push(s.trim());
          return false;
        }
        return true;
      });
      return gardees.join(" ").trim();
    });
  const nouveau = paragraphes.filter((p, i) => p !== "" || String(texte).split(/\n/)[i].trim() === "").join("\n").trim();
  return { texte: retirees.length ? (nouveau === "" ? null : nouveau) : texte, retirees };
}

/** Les couples d'une fiche, répartis : à déplacer (poivre noir), qui restent, et par source. */
async function lireDeplacement(conn, de, vers) {
  const [couples] = await conn.query(
    "SELECT molecule_id, source, notes, percentage, percentage_typical, percentage_min, percentage_max FROM plant_molecules WHERE plant_id = ? ORDER BY molecule_id",
    [de]
  );
  const d = { de, vers, total: couples.length, aDeplacer: [], restent: [], parSource: [], conflits: 0, autres: [] };
  const sources = new Map();
  for (const c of couples) {
    const x = { molecule: Number(c.molecule_id), source: c.source ?? null };
    const va = POIVRE_NOIR.test(`${c.source ?? ""} ${c.notes ?? ""}`);
    (va ? d.aDeplacer : d.restent).push(x);
    const cle = c.source ?? "(sans source)";
    const s = sources.get(cle) ?? { source: cle, deplaces: 0, restent: 0 };
    s[va ? "deplaces" : "restent"]++;
    sources.set(cle, s);
  }
  d.parSource = [...sources.values()].sort((a, b) => b.deplaces + b.restent - (a.deplaces + a.restent) || a.source.localeCompare(b.source));
  const ids = d.aDeplacer.map(c => c.molecule);
  if (ids.length) {
    const [[n]] = await conn.query(`SELECT COUNT(*) AS n FROM plant_molecules WHERE plant_id = ? AND molecule_id IN (${enListe(ids.length)})`, [vers, ...ids]);
    d.conflits = Number(n.n);
    // Ce que d'autres tables de compositions portent pour ces couples : compté, laissé.
    for (const t of ["perfumum_plant_molecules", "chemotypes"]) {
      const cols = await colonnesDe(conn, t).catch(() => null);
      const col = cols?.includes("molecule_id") ? "molecule_id" : cols?.includes("dominant_molecule_id") ? "dominant_molecule_id" : null;
      if (!col || !cols.includes("plant_id")) continue;
      const [[k]] = await conn.query(`SELECT COUNT(*) AS n FROM \`${t}\` WHERE plant_id = ? AND \`${col}\` IN (${enListe(ids.length)})`, [de, ...ids]);
      if (Number(k.n)) d.autres.push({ table: t, lignes: Number(k.n) });
    }
  }
  return d;
}

/** Les références que le déplacement suit, restreintes aux molécules déplacées. */
export const referencesDuDeplacement = ids => {
  const dans = { sql: `molecule_id IN (${enListe(ids.length)})`, params: ids };
  return [
    { table: "plant_molecules", colonne: "plant_id", filtre: dans },
    { table: "molecule_plant_sources", colonne: "plant_id", filtre: dans },
    { table: "litterature_liens", colonne: "entite_id", type: "couple", filtre: { sql: `entite_id2 IN (${enListe(ids.length)})`, params: ids } },
    { table: "litterature_liens", colonne: "plant_id", filtre: { sql: `entite_type = 'couple' AND ${dans.sql}`, params: ids } },
  ];
};

/** Le nom de matière que la composition désigne (règle de Ted, brief N3b). */
async function proposerNom(conn, fiche) {
  const [couples] = await conn.query(
    `SELECT m.name, pm.percentage, pm.percentage_typical, pm.percentage_min, pm.percentage_max
       FROM plant_molecules pm JOIN molecules m ON m.id = pm.molecule_id WHERE pm.plant_id = ?`,
    [fiche]
  );
  const lues = couples.map(c => ({ nom: String(c.name ?? ""), part: pourcent(c) }));
  const part = motif => lues.filter(c => motif.test(c.nom)).reduce((s, c) => (c.part === null ? s : (s ?? 0) + c.part), null);
  const parts = {
    acetateDeLinalyle: part(/ac[ée]tate de linalyle|linalyl acetate/i),
    linalol: part(/^\s*(linalol|linalool|\(?[rs±-]*\)?-?linal(o|oo)l)\s*$/i),
    nerolidol: part(/n[ée]rolidol/i),
    indole: part(/^\s*indole\s*$/i),
  };
  const tete = lues
    .filter(c => c.part !== null)
    .sort((a, b) => b.part - a.part)
    .slice(0, 6);
  const deux = tete.slice(0, 2).map(c => c.nom);
  const enTete = motif => deux.some(n => motif.test(n));
  let nom = "à trancher";
  let motif = "ni la règle du petitgrain ni celle du néroli ne s'applique";
  if ((parts.indole ?? 0) > 0) {
    nom = "néroli";
    motif = `indole présent (${parts.indole} %)${parts.nerolidol ? `, nérolidol ${parts.nerolidol} %` : ""} : la règle donne le néroli`;
    if ((parts.acetateDeLinalyle ?? 0) >= 15) motif += ` ; mais l'acétate de linalyle (${parts.acetateDeLinalyle} %) est élevé pour un néroli : une absolue de fleur d'oranger, ou un mélange, est possible — Ted tranche`;
  } else if (enTete(/ac[ée]tate de linalyle|linalyl acetate/i) && enTete(/linal(o|oo)l/i)) {
    nom = "petitgrain bigarade";
    motif = "l'acétate de linalyle et le linalol en tête, sans indole";
  }
  return { fiche, couples: lues.length, parts, tete, nom, motif };
}

/**
 * Les autres fiches qui portent déjà ce QID, avec leur clé E s'il y en a une. Écrire le QID sur une
 * seconde fiche referait ce que le lot N2 et le point B2 défont (un taxon, deux fiches) : la ligne
 * est signalée, et Ted tranche (par exemple : rattacher la fiche à l'espèce E, type matiere_de).
 */
async function autresPorteurs(conn, qid, id) {
  const [r] = await conn.query(
    `SELECT p.id, p.name, c.cle FROM plants p
       LEFT JOIN nettoyage_cles c ON c.table_nom = 'plants' AND c.ligne_id = p.id
      WHERE p.wikidata_qid = ? AND p.id <> ? ORDER BY p.id`,
    [qid, id],
  );
  return r.map(x => `${x.cle ? `${x.cle} = ` : ""}${x.id} « ${x.name} »`);
}

export async function executer(conn, { appliquer = false, decisions = null } = {}) {
  const sortie = { ecrit: false, lignes: [], deplacement: null, proposition: null, comptes: {} };
  for (const d of decisions ?? lireDecisions()) {
    const { id } = lireFiche(d.fiche);
    const l = { fiche: id, champ: d.champ, actuelle: d["valeur actuelle"] ?? "", retenue: d["valeur retenue"] ?? "", action: d.action, preuve: d.preuve ?? "", etat: null, motif: null, avant: null, apres: null };
    sortie.lignes.push(l);
    const signaler = motif => Object.assign(l, { etat: "signalée", motif, apres: null });
    const p = id ? await lirePlante(conn, id) : null;
    if (!p) {
      signaler(id ? `fiche ${id} absente de plants` : `fiche « ${d.fiche} » illisible`);
      continue;
    }
    l.nom = p.name;
    const raison = quoi => `N3b (n3-corrections) : ${quoi} ; ${l.preuve}`;
    if (l.action === "écrire") {
      if (!CHAMPS_ECRITS.includes(l.champ)) signaler(`champ « ${l.champ} » hors du lot`);
      else if (vide(l.retenue)) signaler(`aucune valeur retenue : ${l.preuve}`);
      else if (l.champ === "wikidata_qid" && (await especeDeMatiere(conn, id))) signaler(`matière rattachée à ${await especeDeMatiere(conn, id)} : pas de QID de taxon sur une matière (règle du lot N3a)`);
      else if (egales(p[l.champ], l.retenue)) l.etat = "déjà";
      else if (relevee(l.actuelle) && !egales(p[l.champ], l.actuelle)) signaler(`la fiche porte « ${montrer(p[l.champ])} », pas « ${l.actuelle} » : changée depuis la lecture`);
      else if (l.champ === "wikidata_qid" && (await autresPorteurs(conn, l.retenue, id)).length) {
        signaler(`${l.retenue} est déjà porté par ${(await autresPorteurs(conn, l.retenue, id)).join(", ")} : une seconde fiche du même taxon ; rien n'est écrit pour ce champ, Ted tranche (rattacher la fiche à l'espèce, type matiere_de ?)`);
      } else Object.assign(l, { etat: "à écrire", avant: p[l.champ], apres: l.retenue, raison: raison(`${l.champ} ${montrer(p[l.champ])} → ${l.retenue}`) });
    } else if (l.action === "garder") {
      if (egales(p[l.champ], l.retenue)) l.etat = "déjà";
      else signaler(`la fiche porte « ${montrer(p[l.champ])} », pas « ${l.retenue} » à garder`);
    } else if (l.action === "déplacer") {
      const v = await resoudre(conn, l.retenue);
      if (!v.id) signaler(`fiche d'arrivée « ${l.retenue} » : ${v.motif ?? "vide"}`);
      else if (!(await lirePlante(conn, v.id))) signaler(`fiche d'arrivée ${v.id} absente de plants`);
      else {
        const dep = await lireDeplacement(conn, id, v.id);
        dep.cle = v.cle;
        sortie.deplacement = dep;
        l.etat = dep.aDeplacer.length ? "à écrire" : "déjà";
        l.raison = raison(`couples de poivre noir de ${id} vers ${v.cle ?? v.id}`);
      }
    } else if (l.action === "retirer les mentions") {
      const cols = await colonnesDe(conn, "plants");
      const champs = cols.filter(c => c === "notes" || /descr/i.test(c));
      const [[ligne]] = await conn.query(`SELECT ${cols.map(c => `\`${c}\``).join(", ")} FROM plants WHERE id = ?`, [id]);
      l.retirees = [];
      l.avantChamps = {};
      l.apresChamps = {};
      for (const c of champs) {
        const r = retirerPhrases(ligne[c], SILPHION_ANTIQUE);
        if (!r.retirees.length) continue;
        l.retirees.push(...r.retirees);
        l.avantChamps[c] = ligne[c];
        l.apresChamps[c] = r.texte;
      }
      // Les autres champs de texte : signalés à Ted, pas retirés.
      l.ailleurs = [];
      for (const c of cols.filter(x => !champs.includes(x) && !["name", "latin_name", "wikidata_qid"].includes(x))) {
        const v = ligne[c];
        if (v === null || v === undefined || typeof v === "number" || v instanceof Date) continue;
        const texte = typeof v === "string" ? v : JSON.stringify(v);
        if (SILPHION_ANTIQUE.test(texte)) l.ailleurs.push({ champ: c, extrait: texte.slice(0, 160) });
      }
      l.etat = l.retirees.length ? "à écrire" : "déjà";
      l.raison = raison(`phrases sur le silphion antique retirées de ${Object.keys(l.avantChamps).join(", ") || "rien"}`);
    } else if (l.action === "aucun rattachement") {
      const [r] = await conn.query("SELECT espece_id, type, origine FROM plante_rattachements WHERE plant_id = ?", [id]);
      if (r.length) signaler(`rattachée à ${r[0].espece_id} (${r[0].type}, ${r[0].origine}) : à retirer à la main, après accord de Ted`);
      else l.etat = "déjà";
    } else if (l.action === "proposer") {
      sortie.proposition = await proposerNom(conn, id);
      sortie.proposition.nomActuel = p.name;
      l.etat = "proposée";
    } else if (/^voir /.test(l.action)) {
      l.etat = "renvoyée";
    } else signaler(`action « ${l.action} » inconnue`);
  }

  if (appliquer) {
    for (const l of sortie.lignes.filter(x => x.etat === "à écrire")) {
      if (l.action === "écrire") await ecrireChamps(conn, "plants", l.fiche, { [l.champ]: l.avant }, { [l.champ]: l.apres }, l.raison);
      else if (l.action === "retirer les mentions") await ecrireChamps(conn, "plants", l.fiche, l.avantChamps, l.apresChamps, l.raison);
      else if (l.action === "déplacer") {
        const d = sortie.deplacement;
        const ids = d.aDeplacer.map(c => c.molecule);
        d.bilans = await enTransaction(conn, c =>
          deplacerLignes(c, { cible: "plants", de: d.de, vers: d.vers, references: referencesDuDeplacement(ids), appliquer: true, raison: l.raison, origine: ORIGINE_N3 })
        );
      }
      l.etat = "écrite";
      sortie.ecrit = true;
    }
  }
  const c = compter(sortie.lignes, ETATS);
  sortie.comptes = { aEcrire: c["à écrire"], ecrites: c["écrite"], deja: c["déjà"], signalees: c["signalée"], proposees: c["proposée"] };
  return sortie;
}

export function decrire(r) {
  const out = ["=== Corrections de fiches (n3-corrections-verifiees.tsv) ==="];
  for (const l of r.lignes) {
    const tete = `${l.fiche ?? "?"}${l.nom ? ` ${l.nom}` : ""} ${l.champ}`;
    if (l.etat === "signalée") out.push(`SIGNALÉE ${tete} : ${l.motif}`);
    else if (l.action === "écrire") out.push(`${l.etat} : ${tete} : ${l.etat === "déjà" ? l.retenue : `${montrer(l.avant)} → ${l.apres}`}`);
    else if (l.action === "garder") out.push(`gardé : ${tete} = ${l.retenue}`);
    else if (l.action === "retirer les mentions") {
      out.push(`${l.etat} : ${tete} : ${l.retirees.length} phrase(s) sur le silphion antique${l.retirees.length ? " :" : ""}`);
      for (const s of l.retirees) out.push(`    − ${s}`);
      for (const a of l.ailleurs ?? []) out.push(`    à lire (pas retiré) : ${a.champ} : ${a.extrait}`);
    } else if (l.action === "aucun rattachement") out.push(`aucun rattachement : ${tete}`);
    else if (l.action === "déplacer" && r.deplacement) {
      const d = r.deplacement;
      out.push(`${l.etat} : ${tete} : ${d.aDeplacer.length} couples de poivre noir vers ${d.cle ?? d.vers} (${d.vers}), ${d.restent.length} restent, sur ${d.total} ; ${d.conflits} existent déjà sur l'espèce (gardés là, complétés)`);
      out.push("    par source (déplacés / restent) :");
      for (const s of d.parSource) out.push(`    ${String(s.deplaces).padStart(5)} / ${String(s.restent).padEnd(5)} ${s.source}`);
      for (const a of d.autres) out.push(`    ${a.table} : ${a.lignes} ligne(s) pour ces couples, laissées sur ${d.de}`);
      for (const b of d.bilans ?? []) out.push(`    ${b.table} ${b.reference} : ${b.redirigees} déplacées, ${b.conflits} en conflit (archivées, retirées)`);
    } else if (l.action === "proposer" && r.proposition) {
      const p = r.proposition;
      out.push(`proposition (rien n'est écrit) : ${tete} « ${p.nomActuel} » → ${p.nom} : ${p.motif}`);
      out.push(`    parts : acétate de linalyle ${p.parts.acetateDeLinalyle ?? "—"} %, linalol ${p.parts.linalol ?? "—"} %, nérolidol ${p.parts.nerolidol ?? "—"} %, indole ${p.parts.indole ?? "—"} % ; ${p.couples} couples`);
      out.push(`    en tête : ${p.tete.map(c => `${c.nom} ${c.part} %`).join(", ")}`);
    } else out.push(`${l.etat} : ${tete}`);
  }
  const c = r.comptes;
  out.push(`Total : ${c.ecrites} écrites, ${c.aEcrire} à écrire, ${c.deja} déjà faites, ${c.signalees} signalées, ${c.proposees} proposées.`);
  out.push(r.ecrit ? `Écrit : chaque ligne archivée d'abord (archive_valeurs, origine « ${ORIGINE_N3} »).` : "Rien n'a été écrit (--liste).");
  return out.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN2(process.argv.slice(2));
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return r.comptes.signalees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
