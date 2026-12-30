#!/usr/bin/env node
/**
 * Lot V1, étape 2 : écrit les concepts d'après les décisions de Ted.
 *
 *   node deploy/glossaire/v1-ecrire.mjs --fichier=/etc/secrets/v1-decisions.tsv
 *       → --liste : ce qui serait écrit, n'écrit rien
 *   … --appliquer    → écrit, en une transaction
 *
 * Le fichier porte des notes de Ted : il n'est jamais dans le dépôt, qui est public. Il se pose dans les
 * « Secret Files » du service Render, le temps de l'écriture.
 *
 * Une seule faute refuse le fichier entier, et toutes sont montrées. Une valeur remplacée ou une ligne
 * retirée est d'abord copiée dans archive_valeurs (origine « vocabulaire-V1 »). Les trois glossaires ne
 * sont jamais modifiés. Rejoué, le script n'a rien à faire. Un concept que le fichier ne nomme plus n'est
 * pas touché : pour l'enlever du site, son statut est « retiré ». Les alignements vers Odeuropa
 * appartiennent à v1-odeuropa.mjs.
 */
import { existsSync, readFileSync } from "node:fs";
import { archiverEtRetirer, enTransaction, lancer, lireOptions, ouvrir } from "../nettoyage/commun.mjs";
import { lireDecisions, lireTsv } from "./commun.mjs";
import { lireLesTermes } from "./v1-lister.mjs";

export const ORIGINE = "vocabulaire-V1";
const POSE_PAR = "v1-ecrire";
const CHAMPS = { definition: "definition", definition_source: "definitionSource", note: "note", categorie: "categorie", statut: "statut", remplace_par: "remplacePar" };

/** Archive puis retire des lignes, par identifiant. */
export async function retirer(conn, table, colonnes, ids, raison, origine) {
  if (ids.length) await archiverEtRetirer(conn, { table, colonnes: ["id", ...colonnes], ligne: ["id"], where: "t.id IN (?)", params: [ids], raison, origine });
}

export async function executer(conn, { texte, appliquer = false }) {
  const travail = async () => {
    const lire = async sql => (await conn.query(sql))[0];
    const enBase = await lire("SELECT id, cle, definition, definition_source, note, categorie, statut, remplace_par FROM concepts");
    const cleDeId = new Map(enBase.map(c => [c.id, c.cle]));
    const libelles = await lire("SELECT id, concept_id, forme, langue, genre, source FROM concept_libelles");
    const liens = (await lire("SELECT id, concept_id, type, cible_concept_id, origine FROM concept_liens WHERE cible_concept_id IS NOT NULL")).map(l => ({ ...l, de: cleDeId.get(l.concept_id), vers: cleDeId.get(l.cible_concept_id) }));
    const origines = await lire("SELECT id, concept_id, table_nom, ligne_id, empreinte FROM concept_origines");
    const termes = await lireLesTermes(conn);

    const voulu = lireDecisions(lireTsv(texte), {
      lignes: new Map(termes.map(t => [t.origine, t])),
      concepts: enBase,
      liens,
      rattachements: new Map(origines.map(o => [`${o.table_nom}:${o.ligne_id}`, cleDeId.get(o.concept_id)])),
    });
    const bilan = {
      erreurs: voulu.erreurs,
      ecartes: voulu.ecartes.length,
      sansDecision: voulu.sansDecision.length,
      concepts: { crees: 0, modifies: 0, inchanges: 0, horsFichier: 0 },
      libelles: { poses: 0, retires: 0 },
      liens: { poses: 0, retires: 0 },
      origines: 0,
      changements: 0,
      details: [],
    };
    if (voulu.erreurs.length) return bilan;

    const ids = new Map(enBase.map(c => [c.cle, c.id]));
    // D'abord tous les concepts : un lien peut viser une clé écrite plus bas dans le fichier.
    const touches = new Set();
    for (const c of voulu.concepts) {
      const avant = enBase.find(x => x.cle === c.cle);
      if (!avant) {
        bilan.concepts.crees++;
        bilan.details.push(`+ ${c.cle} (${c.statut}) : ${c.libelles[0].forme}`);
        if (appliquer) {
          const [r] = await conn.query("INSERT INTO concepts (cle, definition, definition_source, note, categorie, statut, remplace_par) VALUES (?)", [[c.cle, ...Object.values(CHAMPS).map(k => c[k])]]);
          ids.set(c.cle, r.insertId);
        }
        continue;
      }
      const change = Object.entries(CHAMPS).filter(([colonne, k]) => (avant[colonne] ?? null) !== c[k]);
      if (!change.length) continue;
      touches.add(c.cle);
      bilan.changements++;
      bilan.details.push(`~ ${c.cle} : ${change.map(([colonne]) => colonne).join(", ")}`);
      if (appliquer) {
        await conn.query("INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine) VALUES ('concepts', ?, ?, ?, ?)", [avant.id, JSON.stringify(avant), `décision de Ted : ${change.map(([colonne]) => colonne).join(", ")}`, ORIGINE]);
        await conn.query("UPDATE concepts SET ? WHERE id = ?", [Object.fromEntries(change.map(([colonne, k]) => [colonne, c[k]])), avant.id]);
      }
    }

    for (const c of voulu.concepts) {
      const id = ids.get(c.cle);
      /** Pose ce qui manque et retire ce qui n'est plus demandé. */
      const accorder = async (nom, table, presents, demandes, signe, colonnes, valeurs) => {
        const deja = new Set(presents.map(signe));
        const veut = new Set(demandes.map(signe));
        const aPoser = demandes.filter(d => !deja.has(signe(d)));
        const aRetirer = presents.filter(p => !veut.has(signe(p)));
        bilan[nom].poses += aPoser.length;
        bilan[nom].retires += aRetirer.length;
        bilan.changements += aPoser.length + aRetirer.length;
        if (aPoser.length + aRetirer.length) touches.add(c.cle);
        for (const r of aRetirer) bilan.details.push(`- ${c.cle}, ${nom} : ${signe(r)}`);
        for (const r of aPoser) if (enBase.some(x => x.cle === c.cle)) bilan.details.push(`+ ${c.cle}, ${nom} : ${signe(r)}`);
        if (!appliquer) return;
        await retirer(conn, table, colonnes, aRetirer.map(r => r.id), "n'est plus dans les décisions de Ted", ORIGINE);
        for (const d of aPoser) await conn.query(valeurs.sql, valeurs.de(d));
      };
      await accorder("libelles", "concept_libelles", libelles.filter(l => l.concept_id === id), c.libelles, l => `${l.genre} « ${l.forme} » (${l.langue ?? "langue non renseignée"}, ${l.source})`, ["concept_id", "forme", "langue", "genre", "source"], {
        sql: "INSERT INTO concept_libelles (concept_id, forme, langue, genre, source) VALUES (?, ?, ?, ?, ?)",
        de: l => [id, l.forme, l.langue, l.genre, l.source],
      });
      await accorder("liens", "concept_liens", liens.filter(l => l.concept_id === id && l.origine === POSE_PAR), c.liens, l => `${l.type} ${l.cible ?? l.vers}`, ["concept_id", "type", "cible_concept_id", "cible_uri", "provenance", "origine"], {
        // V : chaque lien a été écrit par Ted dans le fichier.
        sql: "INSERT INTO concept_liens (concept_id, type, cible_concept_id, provenance, origine) VALUES (?, ?, ?, 'V', ?)",
        de: l => [id, l.type, ids.get(l.cible), POSE_PAR],
      });
      for (const o of c.origines) {
        const [table, ligne] = o.ref.split(":");
        const deja = origines.find(x => x.table_nom === table && x.ligne_id === Number(ligne));
        if (deja?.empreinte === o.empreinte) continue;
        bilan.origines++;
        bilan.changements++;
        if (!appliquer) continue;
        if (deja) await retirer(conn, "concept_origines", ["concept_id", "table_nom", "ligne_id", "empreinte"], [deja.id], "la ligne d'origine a été relue par Ted", ORIGINE);
        await conn.query("INSERT INTO concept_origines (concept_id, table_nom, ligne_id, empreinte) VALUES (?, ?, ?, ?)", [id, table, Number(ligne), o.empreinte]);
      }
    }
    bilan.changements += bilan.concepts.crees;
    bilan.concepts.modifies = touches.size - voulu.concepts.filter(c => touches.has(c.cle) && !enBase.some(x => x.cle === c.cle)).length;
    bilan.concepts.inchanges = voulu.concepts.length - bilan.concepts.crees - bilan.concepts.modifies;
    bilan.concepts.horsFichier = enBase.filter(x => !voulu.concepts.some(c => c.cle === x.cle)).length;
    return bilan;
  };
  return appliquer ? enTransaction(conn, travail) : travail();
}

/** `--fichier=…`, obligatoire, et les options communes. */
export function lireArguments(argv, nom) {
  const choix = argv.find(a => a.startsWith("--fichier="));
  const { appliquer, inconnues } = lireOptions(argv.filter(a => a !== choix), ["--liste", "--appliquer"]);
  const fichier = choix?.slice("--fichier=".length);
  if (inconnues.length) throw new Error(`Options inconnues : ${inconnues.join(" ")}`);
  if (!fichier) {
    throw new Error(`Il manque le fichier, rien n'est lu. Posez ${nom} dans les « Secret Files » du service Render, puis relancez avec --fichier=/etc/secrets/${nom} (ailleurs : --fichier=<chemin>).`);
  }
  if (!existsSync(fichier)) throw new Error(`Fichier absent : ${fichier}`);
  return { appliquer, texte: readFileSync(fichier, "utf8") };
}

export function direLesErreurs(erreurs) {
  console.error(`Fichier refusé, rien n'est écrit : ${erreurs.length} faute(s).`);
  for (const e of erreurs) console.error(`  - ${e}`);
  return 1;
}

lancer(import.meta.url, async () => {
  const { appliquer, texte } = lireArguments(process.argv.slice(2), "v1-decisions.tsv");
  const conn = await ouvrir();
  try {
    const b = await executer(conn, { texte, appliquer });
    if (b.erreurs.length) return direLesErreurs(b.erreurs);
    for (const d of b.details) console.log(d);
    console.log(`Concepts : ${b.concepts.crees} créés, ${b.concepts.modifies} modifiés, ${b.concepts.inchanges} inchangés, ${b.concepts.horsFichier} en base hors du fichier (non touchés).`);
    console.log(`Libellés : ${b.libelles.poses} posés, ${b.libelles.retires} retirés. Liens : ${b.liens.poses} posés, ${b.liens.retires} retirés.`);
    console.log(`Termes écartés : ${b.ecartes}. Sans décision, laissés hors du vocabulaire : ${b.sansDecision}.`);
    console.log(appliquer ? "Écrit." : "Rien n'est écrit (--appliquer pour écrire).");
    return 0;
  } finally {
    await conn.end();
  }
});
