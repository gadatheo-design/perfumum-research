#!/usr/bin/env node
/**
 * Lot N2, étape 4 : les 18 fiches d'espèce (E01 à E18) de n2-creations.tsv.
 *
 *   node deploy/nettoyage/n2-creations.mjs [--liste|--appliquer] [--json] [--annexe=n3|n4f]
 *
 * Chaque fiche : nom et nom latin = le binôme ; famille du fichier ; règne
 * Plantae ; aucun type de matière ; catégorie de la première matière qui lui
 * est rattachée (n2-plantes-rattachements.tsv) ; statut « brouillon » ; QID
 * vide (les candidats seront vérifiés au lot N3). La clé s'inscrit dans
 * nettoyage_cles. Relancer ne crée rien de plus.
 *
 * Une fiche qui porte déjà le binôme (en name ou en latin_name) bloque la
 * création : elle est signalée et laissée. Sauf un homonyme attendu (troisième
 * complément, 16.12) : les matières qu'on rattache à l'espèce portent son
 * binôme en latin_name. Est attendu un homonyme que l'annexe
 *   - rattache à la même clé (n2-plantes-rattachements.tsv) : « rattachée » ;
 *   - supprime (n2-suppressions.tsv, table plants) : « supprimée » ;
 *   - liste pour cette clé dans n2-homonymes-attendus.tsv : « listée ».
 * Chaque création dit ses homonymes attendus, avec leur cas.
 *
 * Lot N3 (17.12) : --annexe=n3 lit deploy/nettoyage/n3/ (n3-creations.tsv,
 * n3-rattachements.tsv ; ni suppressions ni homonymes listés). La fiche reçoit
 * le QID de n3-qid-verifies.tsv si son verdict est « ok », sinon NULL ; sa note
 * est celle du lot N3. Sans option, l'annexe du lot N2, comme avant.
 *
 * Lot N4f (27.12) : --annexe=n4f lit deploy/nettoyage/n4f/. Aucune matière à rattacher : la
 * catégorie est « autre », et tout homonyme bloque. La note dit la source du nom (article, DOI,
 * lieu) et celle de la famille ; --liste la montre. Un QID « ok » déjà porté par une autre fiche
 * n'est pas écrit (règle du lot N3b) : la fiche est créée sans QID, et le journal nomme le porteur.
 */
import { enTransaction, lancer, ouvrir } from "./commun.mjs";
import { ANNEXES, annexe as lireAnnexe, ficheDeCle, lireOptionsN2 } from "./n2-commun.mjs";
import { tenirNatureAJour } from "./nature-des-plantes.mjs";

export const NOTE = ANNEXES.n2.note;

async function categorieDe(conn, cle, rattachements) {
  const ordre = [
    ...rattachements.filter(r => r["fiche d'espèce"] === cle && r.type === "matiere_de"),
    ...rattachements.filter(r => r["fiche d'espèce"] === cle && r.type !== "matiere_de"),
  ];
  for (const r of ordre) {
    const [[p]] = await conn.query("SELECT category FROM plants WHERE id = ?", [Number(r.plante)]);
    if (p?.category) return { categorie: p.category, depuis: Number(r.plante) };
  }
  return { categorie: "autre", depuis: null };
}

/** Les homonymes attendus d'une clé : identifiant → { cas, raison }. */
function homonymesAttendus(cle, { rattachements, suppressions, homonymes }) {
  const attendus = new Map();
  const ajouter = (plante, cas, raison) => {
    const id = Number(plante);
    if (Number.isInteger(id) && id > 0 && !attendus.has(id)) attendus.set(id, { cas, raison });
  };
  for (const r of rattachements) if (r["fiche d'espèce"] === cle) ajouter(r.plante, "rattachée", r.raison);
  for (const s of suppressions) if (s.table === "plants") ajouter(s.id, "supprimée", s.raison);
  for (const h of homonymes) if (h["clé"] === cle) ajouter(h.plante, "listée", h.raison);
  return attendus;
}

/** Le QID qu'une clé recevra : { qid, motif } (qid null et motif quand il n'y en a pas). */
function qidDeCle(cle, verifies, fichier) {
  if (!verifies) return { qid: null, motif: null };
  const v = verifies.get(cle);
  if (!v) return { qid: null, motif: `clé absente de ${fichier}` };
  if (v.verdict !== "ok" || !v.qid) return { qid: null, motif: `verdict « ${v.verdict} »` };
  return { qid: v.qid, motif: null };
}

/** Une autre plante qui porte déjà ce QID, ou undefined. */
async function porteurDuQid(conn, qid) {
  const [[p]] = await conn.query("SELECT id, name FROM plants WHERE UPPER(TRIM(wikidata_qid)) = ? ORDER BY id LIMIT 1", [qid]);
  return p;
}

export async function executer(conn, { appliquer = false, decisions = {}, annexe = "n2" } = {}) {
  const a = lireAnnexe(annexe);
  const lignes = decisions.creations ?? a.lire(a.creations);
  const rattachements = decisions.rattachements ?? a.lire(a.rattachements);
  const suppressions = decisions.suppressions ?? a.lire(a.suppressions);
  const homonymes = decisions.homonymes ?? a.lire(a.homonymes);
  const verifies = a.qidVerifies ? (decisions.qidVerifies ?? a.qid()) : null;
  const sortie = { ecrit: false, annexe: a.nom, fichier: a.creations, aCreer: 0, creees: 0, dejaCreees: 0, signalees: 0, avecQid: 0, sansQid: 0, fiches: [] };
  for (const l of lignes) {
    const cle = l["clé"];
    const nom = l["nom et nom latin"];
    const fiche = { cle, nom, famille: l.famille, etat: null, id: null, categorie: null, motif: null, homonymesAttendus: [], homonymesBloquants: [] };
    if (verifies) Object.assign(fiche, (({ qid, motif }) => ({ qid, qidMotif: motif }))(qidDeCle(cle, verifies, a.qidVerifies)));
    sortie.fiches.push(fiche);
    const deja = await ficheDeCle(conn, cle);
    if (deja) {
      Object.assign(fiche, { etat: "deja-creee", id: deja.id });
      sortie.dejaCreees++;
      continue;
    }
    const [porteurs] = await conn.query(
      "SELECT id, name FROM plants WHERE LOWER(TRIM(latin_name)) = LOWER(TRIM(?)) OR LOWER(TRIM(name)) = LOWER(TRIM(?)) ORDER BY id",
      [nom, nom]
    );
    const attendus = homonymesAttendus(cle, { rattachements, suppressions, homonymes });
    for (const p of porteurs) {
      const a = attendus.get(Number(p.id));
      if (a) fiche.homonymesAttendus.push({ id: Number(p.id), nom: p.name, cas: a.cas, raison: a.raison });
      else fiche.homonymesBloquants.push({ id: Number(p.id), nom: p.name });
    }
    if (fiche.homonymesBloquants.length) {
      Object.assign(fiche, {
        etat: "signalee",
        motif:
          `une fiche porte déjà ce nom : ${fiche.homonymesBloquants.map(h => `${h.id} ${h.nom}`).join(", ")} ; ` +
          `ni rattachée à cette clé, ni supprimée, ni listée dans ${a.homonymes ?? "un fichier d'homonymes attendus (aucun pour cette annexe)"} ; décision à revoir, rien de créé`,
      });
      sortie.signalees++;
      continue;
    }
    const { categorie, depuis } = await categorieDe(conn, cle, rattachements);
    Object.assign(fiche, { categorie, depuisFiche: depuis });
    if (a.qidUnique && fiche.qid) {
      const p = await porteurDuQid(conn, fiche.qid);
      if (p) Object.assign(fiche, { qid: null, qidMotif: `${fiche.qid} « ok », mais déjà porté par plants ${p.id} ${p.name}` });
    }
    if (a.noteDe) fiche.note = a.noteDe(l);
    if (verifies) sortie[fiche.qid ? "avecQid" : "sansQid"]++;
    if (!appliquer) {
      fiche.etat = "a-creer";
      sortie.aCreer++;
      continue;
    }
    fiche.id = await enTransaction(conn, async c => {
      const [ins] = await c.query(
        `INSERT INTO plants (name, latin_name, family, kingdom, category, material_type, validation_status, wikidata_qid, notes)
         VALUES (?, ?, ?, 'Plantae', ?, NULL, 'brouillon', ?, ?)`,
        [nom, nom, l.famille || null, categorie, fiche.qid ?? null, fiche.note ?? a.note]
      );
      await c.query("INSERT INTO nettoyage_cles (cle, table_nom, ligne_id) VALUES (?, 'plants', ?)", [cle, ins.insertId]);
      // Lot N4b : une fiche à clé E est une espèce (sans effet avant la migration).
      await tenirNatureAJour(c, [ins.insertId], { raison: `création de la fiche d'espèce ${cle}`, origine: a.origine });
      return ins.insertId;
    });
    fiche.etat = "creee";
    sortie.creees++;
    sortie.ecrit = true;
  }
  return sortie;
}

const cas = h => (h.cas === "listée" && h.raison ? `listée : ${h.raison}` : h.cas);
const attendus = f => (f.homonymesAttendus?.length ? ` ; homonymes attendus : ${f.homonymesAttendus.map(h => `${h.id} ${h.nom} (${cas(h)})`).join(", ")}` : "");

const qid = f => (!("qid" in f) ? "" : f.qid ? ` ; QID ${f.qid}` : ` ; sans QID (${f.qidMotif})`);

export function decrire(r) {
  const out = [`=== Fiches d'espèce (${r.fichier ?? "n2-creations.tsv"}) ===`];
  for (const f of r.fiches) {
    if (f.etat === "deja-creee") out.push(`${f.cle} ${f.nom} : déjà créée (plants ${f.id})`);
    else if (f.etat === "signalee") out.push(`${f.cle} ${f.nom} : SIGNALÉE — ${f.motif}${attendus(f)}`);
    else
      out.push(
        `${f.cle} ${f.nom} : ${f.etat === "creee" ? `créée (plants ${f.id})` : "à créer"} ; famille ${f.famille || "—"} ; catégorie ${f.categorie}${f.depuisFiche ? ` (celle de ${f.depuisFiche})` : ""}${qid(f)}${attendus(f)}`,
        ...(f.note ? f.note.split("\n").slice(1).map(n => `    ${n}`) : [])
      );
  }
  out.push(`Total : ${r.creees} créées, ${r.aCreer} à créer, ${r.dejaCreees} déjà créées, ${r.signalees} signalées.`);
  if (r.avecQid || r.sansQid) out.push(`QID : ${r.avecQid} fiches avec le QID vérifié (« ok »), ${r.sansQid} sans QID.`);
  out.push(r.ecrit ? "Écrit : fiches créées et clés inscrites dans nettoyage_cles." : "Rien n'a été écrit (--liste).");
  return out.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN2(process.argv.slice(2), ["--annexe"]);
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer, annexe: o.annexe });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return r.signalees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
