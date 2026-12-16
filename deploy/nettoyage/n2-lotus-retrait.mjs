#!/usr/bin/env node
/**
 * Lot N2, deuxième complément (16.12) : défaire l'application de LOTUS qui a
 * déjà tourné sur la vraie base selon l'ancienne règle (une fiche par
 * lecture), avant les fusions. La nouvelle application, une fiche par taxon,
 * se fera après les scripts de N2.
 *
 *   node deploy/nettoyage/n2-lotus-retrait.mjs [--liste|--appliquer] [--json]
 *
 * Pour les lots « lotus-application » finis, interrompus ou en erreur :
 *   1. les couples de plant_molecules que leurs liens de méthode A ont créés
 *      (couple_cree = 1, source « LOTUS (Wikidata) ») sont archivés, puis
 *      retirés, sauf si un autre lien A automatique ou validé les soutient.
 *      Un couple qui existait avant l'application n'est jamais retiré ;
 *   2. leurs liens de méthode A sont archivés, puis retirés, avec leurs
 *      jugements (litterature_jugements). Un lien validé ou rejeté par un
 *      administrateur reste, et il est compté ;
 *   3. les fiches de bibliography_entries que ces lots ont créées (clé l3-,
 *      litterature_fiches) et que plus rien ne désigne dans la carte des
 *      références (journaux et provenance mis à part) sont archivées, puis
 *      retirées, avec leur ligne de litterature_fiches. Une fiche réunie
 *      depuis par la recherche des DOI par le titre (lot L2 : entrees_notion)
 *      ou désignée par un autre lien reste.
 * Les lectures (litterature_lotus_*) et les lots restent : la nouvelle
 * application les relit. Une application « en cours » arrête le script.
 *
 * Pourquoi pas « Retirer les liens d'un lot » (lot L3) : il garde les liens,
 * passés « retiré ». Or l'application compte comme « déjà là » tout lien A
 * d'un couple et d'une fiche, quel que soit son statut, et la clé unique de
 * litterature_liens refuserait d'en poser un second : la nouvelle application
 * ne reposerait rien. Il garde aussi les fiches, et tout tient dans une seule
 * transaction et une seule requête de la page.
 *
 * Archive : archive_valeurs, origine « nettoyage-N2 ». Une transaction par
 * paquet de 500. Relancé, il ne fait rien de plus.
 */
import { archiverEtRetirer, chargerCarte, enTransaction, lancer, lireStructure, nb, ouvrir, PAQUET, q, referencesVers } from "./commun.mjs";
import { ORIGINE_N2 } from "./fusionner.mjs";
import { lireOptionsN2 } from "./n2-commun.mjs";

export const SOURCE_LOTUS = "LOTUS (Wikidata)";
/** Les statuts qu'un retrait ôte ; « validé » et « rejeté » sont des décisions d'un administrateur. */
export const STATUTS_RETIRES = ["automatique", "proposé", "retiré"];
const STATUTS_GARDES = ["validé", "rejeté"];

const enListe = valeurs => valeurs.map(() => "?").join(", ");

/**
 * options : { appliquer, lots? }. `lots` restreint le retrait à ces lots
 * d'application (pour les tests) ; par défaut, tous les lots
 * « lotus-application » qui ne sont pas en cours.
 */
export async function executer(conn, { appliquer = false, lots = null } = {}) {
  const sortie = {
    ecrit: false,
    arrete: null,
    lots: [],
    liens: { aRetirer: 0, retires: 0, gardes: 0, parStatut: {}, jugements: 0 },
    couples: { candidats: 0, aRetirer: 0, retires: 0, soutenus: 0, dAvant: 0 },
    fiches: { creees: 0, aRetirer: 0, retirees: 0, gardees: 0, designeesPar: {} },
    // Le total de plant_molecules maintenant, dont la source « LOTUS (Wikidata) », et attendu après le retrait.
    plantMolecules: { avant: 0, lotus: 0, apres: 0 },
  };
  const [tous] = await conn.query("SELECT id, etat, cree_le, comptes FROM litterature_lots WHERE nature = 'lotus-application' ORDER BY id");
  const enCours = tous.filter(l => l.etat === "en cours");
  if (enCours.length) {
    sortie.arrete = `application LOTUS en cours (lot ${enCours.map(l => l.id).join(", ")}) : l'attendre ou l'interrompre (redémarrage), puis relancer`;
    return sortie;
  }
  const [[pm]] = await conn.query("SELECT COUNT(*) AS n, COALESCE(SUM(source = ?), 0) AS lotus FROM plant_molecules", [SOURCE_LOTUS]);
  sortie.plantMolecules = { avant: Number(pm.n), lotus: Number(pm.lotus), apres: Number(pm.n) };
  const vises = tous.filter(l => !lots || lots.includes(Number(l.id)));
  sortie.lots = vises.map(l => ({ id: Number(l.id), etat: l.etat, creeLe: l.cree_le }));
  const ids = sortie.lots.map(l => l.id);
  if (!ids.length) return sortie;

  // Comptes.
  const [statuts] = await conn.query(
    `SELECT statut, COUNT(*) AS n FROM litterature_liens WHERE methode = 'A' AND lot_id IN (${enListe(ids)}) GROUP BY statut`,
    ids
  );
  for (const s of statuts) {
    sortie.liens.parStatut[s.statut] = Number(s.n);
    if (STATUTS_RETIRES.includes(s.statut)) sortie.liens.aRetirer += Number(s.n);
    if (STATUTS_GARDES.includes(s.statut)) sortie.liens.gardes += Number(s.n);
  }
  const liensVises = `l.methode = 'A' AND l.lot_id IN (${enListe(ids)}) AND l.statut IN (${enListe(STATUTS_RETIRES)})`;
  const paramsVises = [...ids, ...STATUTS_RETIRES];

  // 1. Les couples créés : candidats, puis ceux qu'aucun autre lien ne soutient.
  const [candidats] = await conn.query(
    `SELECT DISTINCT l.plant_id, l.molecule_id FROM litterature_liens l WHERE ${liensVises} AND l.couple_cree = 1 AND l.plant_id IS NOT NULL AND l.molecule_id IS NOT NULL ORDER BY 1, 2`,
    paramsVises
  );
  sortie.couples.candidats = candidats.length;
  const aRetirer = [];
  for (let i = 0; i < candidats.length; i += PAQUET) {
    const paquet = candidats.slice(i, i + PAQUET);
    const paires = paquet.map(() => "(?, ?)").join(", ");
    const params = paquet.flatMap(c => [c.plant_id, c.molecule_id]);
    const [presents] = await conn.query(`SELECT plant_id, molecule_id, source FROM plant_molecules WHERE (plant_id, molecule_id) IN (${paires})`, params);
    const [soutenus] = await conn.query(
      `SELECT DISTINCT l.plant_id, l.molecule_id FROM litterature_liens l
        WHERE l.methode = 'A' AND l.statut IN ('automatique', 'validé') AND (l.plant_id, l.molecule_id) IN (${paires})
          AND NOT (${liensVises})`,
      [...params, ...paramsVises]
    );
    const soutien = new Set(soutenus.map(s => `${s.plant_id}:${s.molecule_id}`));
    for (const p of presents) {
      const cle = `${p.plant_id}:${p.molecule_id}`;
      if (p.source !== SOURCE_LOTUS) sortie.couples.dAvant += 1;
      else if (soutien.has(cle)) sortie.couples.soutenus += 1;
      else aRetirer.push(p);
    }
  }
  sortie.couples.aRetirer = aRetirer.length;

  // 3 (compté d'abord). Les fiches créées par ces lots.
  const [creees] = await conn.query(
    `SELECT f.bibliography_entry_id AS id FROM litterature_fiches f JOIN bibliography_entries b ON b.id = f.bibliography_entry_id
      WHERE f.lot_id IN (${enListe(ids)}) AND b.entry_key LIKE 'l3-%' ORDER BY 1`,
    ids
  );
  sortie.fiches.creees = creees.length;
  const carte = chargerCarte();
  const structure = await lireStructure(conn);
  const fichesLibres = async () => {
    const libres = [];
    const designeesPar = {};
    for (let i = 0; i < creees.length; i += PAQUET) {
      const paquet = creees.slice(i, i + PAQUET).map(f => Number(f.id));
      const tenues = new Set();
      for (const r of await referencesVers(conn, carte, structure, "bibliography_entries", paquet)) {
        if (r.categorie === "journal" || r.reference.startsWith("litterature_fiches.")) continue;
        // Un lien A de ces lots qui va être retiré ne tient pas la fiche.
        if (r.reference.startsWith("litterature_liens.")) {
          const [[n]] = await conn.query(
            `SELECT COUNT(*) AS n FROM litterature_liens l WHERE l.bibliography_entry_id = ? AND NOT (${liensVises})`,
            [r.id, ...paramsVises]
          );
          if (!Number(n.n)) continue;
        }
        tenues.add(r.id);
        const nom = r.reference.split(" ")[0];
        designeesPar[nom] = (designeesPar[nom] ?? 0) + 1;
      }
      for (const id of paquet) if (!tenues.has(id)) libres.push(id);
    }
    return { libres, designeesPar };
  };
  const avant = await fichesLibres();
  sortie.fiches.aRetirer = avant.libres.length;
  sortie.fiches.gardees = creees.length - avant.libres.length;
  sortie.fiches.designeesPar = avant.designeesPar;

  sortie.plantMolecules.apres = sortie.plantMolecules.avant - sortie.couples.aRetirer;
  if (!appliquer) return sortie;
  sortie.ecrit = true;

  // 1. Couples.
  for (let i = 0; i < aRetirer.length; i += PAQUET) {
    const paquet = aRetirer.slice(i, i + PAQUET);
    const r = await enTransaction(conn, c =>
      archiverEtRetirer(c, {
        table: "plant_molecules",
        colonnes: structure.get("plant_molecules"),
        ligne: ["plant_id", "molecule_id"],
        where: `(t.plant_id, t.molecule_id) IN (${paquet.map(() => "(?, ?)").join(", ")}) AND t.source = ?`,
        params: [...paquet.flatMap(p => [p.plant_id, p.molecule_id]), SOURCE_LOTUS],
        raison: "retrait de l'application LOTUS d'avant le lot N2 : couple créé par elle",
        origine: ORIGINE_N2,
      })
    );
    sortie.couples.retires += r.retirees;
  }

  // 2. Liens, avec leurs jugements, par paquets.
  for (;;) {
    const [lot] = await conn.query(`SELECT l.id FROM litterature_liens l WHERE ${liensVises} ORDER BY l.id LIMIT ${PAQUET}`, paramsVises);
    if (!lot.length) break;
    const idsLiens = lot.map(l => Number(l.id));
    await enTransaction(conn, async c => {
      const j = await archiverEtRetirer(c, {
        table: "litterature_jugements",
        colonnes: structure.get("litterature_jugements"),
        ligne: ["id"],
        where: "t.lien_id IN (?)",
        params: [idsLiens],
        raison: "retrait de l'application LOTUS d'avant le lot N2 : jugement d'un lien retiré",
        origine: ORIGINE_N2,
      });
      sortie.liens.jugements += j.retirees;
      const r = await archiverEtRetirer(c, {
        table: "litterature_liens",
        colonnes: structure.get("litterature_liens"),
        ligne: ["id"],
        where: "t.id IN (?)",
        params: [idsLiens],
        raison: "retrait de l'application LOTUS d'avant le lot N2 : lien de méthode A",
        origine: ORIGINE_N2,
      });
      sortie.liens.retires += r.retirees;
    });
  }

  // 3. Fiches que plus rien ne désigne, recalculées après le retrait des liens.
  const apres = await fichesLibres();
  for (let i = 0; i < apres.libres.length; i += PAQUET) {
    const paquet = apres.libres.slice(i, i + PAQUET);
    await enTransaction(conn, async c => {
      await archiverEtRetirer(c, {
        table: "litterature_fiches",
        colonnes: structure.get("litterature_fiches"),
        ligne: ["id"],
        where: "t.bibliography_entry_id IN (?)",
        params: [paquet],
        raison: "retrait de l'application LOTUS d'avant le lot N2 : provenance d'une fiche retirée",
        origine: ORIGINE_N2,
      });
      const r = await archiverEtRetirer(c, {
        table: "bibliography_entries",
        colonnes: structure.get("bibliography_entries"),
        ligne: ["id"],
        where: "t.id IN (?) AND t.entry_key LIKE 'l3-%'",
        params: [paquet],
        raison: "retrait de l'application LOTUS d'avant le lot N2 : fiche l3- que plus rien ne désigne",
        origine: ORIGINE_N2,
      });
      sortie.fiches.retirees += r.retirees;
    });
  }
  return sortie;
}

export function decrire(r) {
  const L = [r.ecrit ? "=== Retrait de l'application LOTUS — appliqué ===" : "=== Retrait de l'application LOTUS — liste (rien n'est écrit) ===", ""];
  if (r.arrete) {
    L.push(`ARRÊT : ${r.arrete}. Rien n'a été écrit.`);
    return L.join("\n");
  }
  if (!r.lots.length) {
    L.push("Aucun lot « lotus-application » : rien à retirer.");
    return L.join("\n");
  }
  L.push(`Lots d'application : ${r.lots.map(l => `${l.id} (${l.etat})`).join(", ")}.`);
  const s = Object.entries(r.liens.parStatut).map(([k, v]) => `${k} ${nb(v)}`).join(", ");
  L.push(`Liens de méthode A : ${s || "aucun"}.`);
  L.push(`  à retirer : ${nb(r.liens.aRetirer)} ; gardés (validés ou rejetés par un administrateur) : ${nb(r.liens.gardes)}.`);
  L.push(
    `Couples créés par l'application : ${nb(r.couples.candidats)} — à retirer ${nb(r.couples.aRetirer)}, ` +
      `soutenus par un autre lien ${nb(r.couples.soutenus)}, d'une autre source (gardés) ${nb(r.couples.dAvant)}.`
  );
  L.push(
    `plant_molecules : ${nb(r.plantMolecules.avant)} couples ${r.ecrit ? "avant" : "maintenant"}, dont ${nb(r.plantMolecules.lotus)} de source « LOTUS (Wikidata) » ; ` +
      `${nb(r.plantMolecules.apres)} après le retrait.`
  );
  L.push(`Fiches l3- créées par l'application : ${nb(r.fiches.creees)} — à retirer ${nb(r.fiches.aRetirer)}, gardées ${nb(r.fiches.gardees)}.`);
  for (const [ref, n] of Object.entries(r.fiches.designeesPar)) L.push(`  gardées car désignées par ${ref} : ${nb(n)}`);
  L.push("Les lectures (litterature_lotus_*) et les lots restent.", "");
  if (r.ecrit) {
    L.push(
      `Écrit : ${nb(r.couples.retires)} couples, ${nb(r.liens.retires)} liens (et ${nb(r.liens.jugements)} jugements), ${nb(r.fiches.retirees)} fiches, ` +
        `chacun archivé d'abord (archive_valeurs, origine « ${ORIGINE_N2} »).`
    );
  } else {
    L.push("Rien n'a été écrit (--liste). Relancer avec --appliquer pour écrire.");
  }
  return L.join("\n");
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
    return r.arrete ? 3 : 0;
  } finally {
    await conn.end();
  }
});
