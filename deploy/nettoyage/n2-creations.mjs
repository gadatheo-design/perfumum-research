#!/usr/bin/env node
/**
 * Lot N2, étape 4 : les 18 fiches d'espèce (E01 à E18) de n2-creations.tsv.
 *
 *   node deploy/nettoyage/n2-creations.mjs [--liste|--appliquer] [--json]
 *
 * Chaque fiche : nom et nom latin = le binôme ; famille du fichier ; règne
 * Plantae ; aucun type de matière ; catégorie de la première matière qui lui
 * est rattachée (n2-plantes-rattachements.tsv) ; statut « brouillon » ; QID
 * vide (les candidats seront vérifiés au lot N3). La clé s'inscrit dans
 * nettoyage_cles. Une fiche du même nom latin déjà en base : la création est
 * signalée et laissée. Relancer ne crée rien de plus.
 */
import { enTransaction, lancer, ouvrir } from "./commun.mjs";
import { ficheDeCle, lireOptionsN2, lireTsv } from "./n2-commun.mjs";

export const NOTE = "Fiche d'espèce créée par le nettoyage (lot N2, 15.12.2026) pour rattacher ses matières premières et ses variétés.";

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

export async function executer(conn, { appliquer = false, decisions = {} } = {}) {
  const lignes = decisions.creations ?? lireTsv("n2-creations.tsv");
  const rattachements = decisions.rattachements ?? lireTsv("n2-plantes-rattachements.tsv");
  const sortie = { ecrit: false, aCreer: 0, creees: 0, dejaCreees: 0, signalees: 0, fiches: [] };
  for (const l of lignes) {
    const cle = l["clé"];
    const nom = l["nom et nom latin"];
    const fiche = { cle, nom, famille: l.famille, etat: null, id: null, categorie: null, motif: null };
    sortie.fiches.push(fiche);
    const deja = await ficheDeCle(conn, cle);
    if (deja) {
      Object.assign(fiche, { etat: "deja-creee", id: deja.id });
      sortie.dejaCreees++;
      continue;
    }
    const [homonymes] = await conn.query("SELECT id FROM plants WHERE LOWER(TRIM(latin_name)) = LOWER(TRIM(?)) OR LOWER(TRIM(name)) = LOWER(TRIM(?))", [nom, nom]);
    if (homonymes.length) {
      Object.assign(fiche, { etat: "signalee", motif: `une fiche porte déjà ce nom : ${homonymes.map(h => h.id).join(", ")} ; décision à revoir, rien de créé` });
      sortie.signalees++;
      continue;
    }
    const { categorie, depuis } = await categorieDe(conn, cle, rattachements);
    Object.assign(fiche, { categorie, depuisFiche: depuis });
    if (!appliquer) {
      fiche.etat = "a-creer";
      sortie.aCreer++;
      continue;
    }
    fiche.id = await enTransaction(conn, async c => {
      const [ins] = await c.query(
        `INSERT INTO plants (name, latin_name, family, kingdom, category, material_type, validation_status, wikidata_qid, notes)
         VALUES (?, ?, ?, 'Plantae', ?, NULL, 'brouillon', NULL, ?)`,
        [nom, nom, l.famille || null, categorie, NOTE]
      );
      await c.query("INSERT INTO nettoyage_cles (cle, table_nom, ligne_id) VALUES (?, 'plants', ?)", [cle, ins.insertId]);
      return ins.insertId;
    });
    fiche.etat = "creee";
    sortie.creees++;
    sortie.ecrit = true;
  }
  return sortie;
}

export function decrire(r) {
  const out = ["=== Fiches d'espèce (n2-creations.tsv) ==="];
  for (const f of r.fiches) {
    if (f.etat === "deja-creee") out.push(`${f.cle} ${f.nom} : déjà créée (plants ${f.id})`);
    else if (f.etat === "signalee") out.push(`${f.cle} ${f.nom} : SIGNALÉE — ${f.motif}`);
    else out.push(`${f.cle} ${f.nom} : ${f.etat === "creee" ? `créée (plants ${f.id})` : "à créer"} ; famille ${f.famille || "—"} ; catégorie ${f.categorie}${f.depuisFiche ? ` (celle de ${f.depuisFiche})` : ""}`);
  }
  out.push(`Total : ${r.creees} créées, ${r.aCreer} à créer, ${r.dejaCreees} déjà créées, ${r.signalees} signalées.`);
  out.push(r.ecrit ? "Écrit : fiches créées et clés inscrites dans nettoyage_cles." : "Rien n'a été écrit (--liste).");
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
    return r.signalees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
