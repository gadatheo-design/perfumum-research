#!/usr/bin/env node
/**
 * Lot N2, deuxième complément (16.12) : essayer le retrait de l'application
 * LOTUS (deploy/nettoyage/n2-lotus-retrait.mjs) à la taille de la vraie base.
 *
 *   DATABASE_URL=mysql://…/perfumum_echelle_test node tools/essai-retrait-lotus.mjs [--liens=73000] [--couples=47000] [--fiches=5123] [--ecrire-seulement] [--etat-production[=20500]]
 *
 * Écrit, dans une base de test chargée « à l'échelle » (TEST_DB_ECHELLE=reelle
 * pnpm test:db:load), une application LOTUS synthétique de la taille relevée
 * sur la vraie base le 16.12 : un lot « lotus-application » fini, des fiches
 * l3- (et leur provenance), des couples « LOTUS (Wikidata) » créés, des liens
 * de méthode A. Puis il lance le retrait en --liste et en --appliquer, et
 * dit le temps de chacun. --ecrire-seulement écrit l'application et s'arrête
 * (pour essayer un autre retrait). --etat-production (lot N2 bis) laisse
 * ensuite l'état que montrait la vraie base le 16.12 après l'arrêt du premier
 * passage : liens et provenance archivés puis retirés, 20 500 couples (ou le
 * nombre donné) archivés puis retirés, fiches l3- restées ; et s'arrête.
 * Contenu synthétique ; aucune donnée réelle.
 * Refuse une base dont le nom ne finit pas par « _test ».
 */
import { ouvrir } from "../deploy/nettoyage/commun.mjs";
import { decrire, executer, SOURCE_LOTUS } from "../deploy/nettoyage/n2-lotus-retrait.mjs";

const option = (nom, defaut) => {
  const a = process.argv.find(x => x.startsWith(`--${nom}=`));
  return a ? Number(a.split("=")[1]) : defaut;
};
const LIENS = option("liens", 73_000);
const COUPLES = option("couples", 47_000);
const FICHES = option("fiches", 5_123);
const PAQUET = 1_000;

async function parPaquets(conn, sqlDebut, gabarit, lignes) {
  for (let i = 0; i < lignes.length; i += PAQUET) {
    const p = lignes.slice(i, i + PAQUET);
    await conn.query(`${sqlDebut} VALUES ${p.map(() => gabarit).join(", ")}`, p.flat());
  }
}

const conn = await ouvrir();
try {
  const [[{ base }]] = await conn.query("SELECT DATABASE() AS base");
  if (!String(base).endsWith("_test")) throw new Error(`base « ${base} » : l'essai n'écrit que dans une base de test (nom en _test)`);

  const plantes = (await conn.query("SELECT id FROM plants ORDER BY id"))[0].map(r => Number(r.id));
  const molecules = (await conn.query("SELECT id FROM molecules ORDER BY id"))[0].map(r => Number(r.id));
  const existants = new Set((await conn.query("SELECT plant_id, molecule_id FROM plant_molecules"))[0].map(r => `${r.plant_id}:${r.molecule_id}`));
  console.log(`Base ${base} : ${plantes.length} plantes, ${molecules.length} molécules, ${existants.size} couples.`);

  const [lot] = await conn.query("INSERT INTO litterature_lots (nature, methode, etat, note) VALUES ('lotus-application', 'A', 'fini', 'essai du retrait (lot N2)')");
  const lotId = lot.insertId;

  // Fiches l3- et leur provenance.
  const debutFiches = Date.now();
  const cles = Array.from({ length: FICHES }, (_, i) => `l3-essai-retrait-${lotId}-${i}`);
  await parPaquets(conn, "INSERT INTO bibliography_entries (entry_key, entry_type, title, year)", "(?, 'article', ?, 2020)", cles.map(c => [c, `Essai ${c}`]));
  const fiches = (await conn.query("SELECT id FROM bibliography_entries WHERE entry_key LIKE ? ORDER BY id", [`l3-essai-retrait-${lotId}-%`]))[0].map(r => Number(r.id));
  await parPaquets(conn, "INSERT INTO litterature_fiches (bibliography_entry_id, methode, lot_id)", "(?, 'A', ?)", fiches.map(f => [f, lotId]));

  // Couples créés : des paires qui n'existaient pas.
  const couples = [];
  for (let k = 0; couples.length < COUPLES && k < COUPLES * 20; k++) {
    const p = plantes[k % plantes.length];
    const m = molecules[(k * 7919 + Math.floor(k / plantes.length)) % molecules.length];
    const cle = `${p}:${m}`;
    if (existants.has(cle)) continue;
    existants.add(cle);
    couples.push([p, m]);
  }
  await parPaquets(conn, "INSERT INTO plant_molecules (plant_id, molecule_id, source, notes)", "(?, ?, ?, 'essai du retrait')", couples.map(([p, m]) => [p, m, SOURCE_LOTUS]));

  // Liens : un par couple, puis un second (autre fiche) jusqu'au total.
  const liens = [];
  for (let k = 0; liens.length < LIENS; k++) {
    const [p, m] = couples[k % couples.length];
    const second = k >= couples.length;
    const fiche = fiches[(k * 31) % fiches.length];
    liens.push([p, m, fiche, p, m, second ? 0 : 1, lotId]);
  }
  await parPaquets(
    conn,
    "INSERT IGNORE INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, plant_id, molecule_id, couple_cree, statut, lot_id)",
    "('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', ?, ?, ?, 'automatique', ?)",
    liens
  );
  const [[{ n }]] = await conn.query("SELECT COUNT(*) AS n FROM litterature_liens WHERE lot_id = ?", [lotId]);
  console.log(`Application synthétique (lot ${lotId}) : ${fiches.length} fiches l3-, ${couples.length} couples, ${n} liens — écrite en ${((Date.now() - debutFiches) / 1000).toFixed(1)} s.`);

  const etatProduction = process.argv.find(a => a === "--etat-production" || a.startsWith("--etat-production="));
  if (etatProduction) {
    // Ce qu'un passage coupé de l'ancien script laissait : écrit comme il l'écrivait (archive d'abord).
    const partis = etatProduction.includes("=") ? Number(etatProduction.split("=")[1]) : 20_500;
    const raison = "retrait de l'application LOTUS d'avant le lot N2 : ";
    await conn.query(
      `INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine)
       SELECT 'litterature_liens', id, JSON_OBJECT('id', id, 'lot_id', lot_id, 'plant_id', plant_id, 'molecule_id', molecule_id, 'bibliography_entry_id', bibliography_entry_id, 'couple_cree', couple_cree), ?, 'nettoyage-N2'
         FROM litterature_liens WHERE lot_id = ?`,
      [`${raison}lien de méthode A`, lotId]
    );
    await conn.query("DELETE FROM litterature_liens WHERE lot_id = ?", [lotId]);
    await conn.query(
      `INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine)
       SELECT 'litterature_fiches', id, JSON_OBJECT('id', id, 'bibliography_entry_id', bibliography_entry_id, 'lot_id', lot_id, 'methode', methode), ?, 'nettoyage-N2'
         FROM litterature_fiches WHERE lot_id = ?`,
      [`${raison}provenance d'une fiche retirée`, lotId]
    );
    await conn.query("DELETE FROM litterature_fiches WHERE lot_id = ?", [lotId]);
    await conn.query(
      `INSERT INTO archive_valeurs (table_nom, ligne_cle, valeurs, raison, origine)
       SELECT 'plant_molecules', JSON_OBJECT('plant_id', plant_id, 'molecule_id', molecule_id), JSON_OBJECT('plant_id', plant_id, 'molecule_id', molecule_id, 'source', source), ?, 'nettoyage-N2'
         FROM plant_molecules WHERE source = ? ORDER BY plant_id, molecule_id LIMIT ${Math.trunc(partis)}`,
      [`${raison}couple créé`, SOURCE_LOTUS]
    );
    await conn.query(`DELETE FROM plant_molecules WHERE source = ? ORDER BY plant_id, molecule_id LIMIT ${Math.trunc(partis)}`, [SOURCE_LOTUS]);
    const [[pm]] = await conn.query("SELECT COUNT(*) AS n, SUM(source = ?) AS lotus FROM plant_molecules", [SOURCE_LOTUS]);
    console.log(`État de production : liens et provenance retirés, ${partis} couples retirés ; plant_molecules ${pm.n} couples, dont ${pm.lotus} de source LOTUS.`);
  } else if (process.argv.includes("--ecrire-seulement")) {
    console.log(`lot ${lotId}`);
    process.exitCode = 0;
  } else for (const appliquer of [false, true]) {
    const t = Date.now();
    const r = await executer(conn, { appliquer, lots: [lotId] });
    console.log(`\n--- ${appliquer ? "--appliquer" : "--liste"} : ${((Date.now() - t) / 1000).toFixed(1)} s ---`);
    console.log(decrire(r));
  }
  if (!process.argv.includes("--ecrire-seulement") && !etatProduction) {
    const t = Date.now();
    const r = await executer(conn, { appliquer: true, lots: [lotId] });
    console.log(`\n--- second --appliquer : ${((Date.now() - t) / 1000).toFixed(1)} s ; liens ${r.liens.retires}, couples ${r.couples.retires}, fiches ${r.fiches.retirees} ---`);
  }
} finally {
  await conn.end();
}
