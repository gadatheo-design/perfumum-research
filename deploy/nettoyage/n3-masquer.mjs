#!/usr/bin/env node
/**
 * Lot N3d, C10 : masquer les fiches de taxon sans contenu (table plantes_masquees).
 *
 *   node deploy/nettoyage/n3-masquer.mjs [--liste|--appliquer] [--demasquer] [--json] [--entre=MIN-MAX]
 *
 * Une fiche de plante est masquée quand elle est
 *   - importée de Wikidata (note « Importé depuis Wikidata ») : raison « C10 : importée de Wikidata,
 *     sans contenu » ;
 *   - un rang de classification de l'annexe C-categories.tsv (section, série, sous-genre : C2) :
 *     raison « C2 : rang de classification… » ;
 *   - ou un cultivar importé sans contenu de n2-a-examiner (2010800 à 2010802, 2100364, 2100365) :
 *     raison « C10 : cultivar importé sans contenu (n2-a-examiner) » ;
 * ET qu'elle n'a aucun contenu : aucune molécule (plant_molecules), aucun lien d'article
 * (bibliography_entity_links), aucun lien de la littérature non retiré (litterature_liens), aucun
 * énoncé dont elle est le sujet ou l'objet (enonces, type « Taxon »), aucun rattachement dans un sens
 * ou dans l'autre (plante_rattachements), aucune variété (plant_varieties), aucune signature
 * olfactive, aucune recette (cigarillo_recipe_ingredients, ou une matière tirée d'elle dans une
 * recette), aucune matière première tirée d'elle (raw_materials), aucun terroir (plant_terroirs).
 * Les trois derniers critères s'ajoutent à ceux du brief : ils ne font que garder publiques des
 * fiches qui ont quelque chose à montrer.
 *
 * Masquer n'écrit qu'une ligne de plantes_masquees (raison, origine « nettoyage-N3 ») : la fiche ne
 * change pas, rien n'est supprimé. Un rang C2 ou un cultivar qui a un contenu n'est pas masqué : il
 * est signalé (code de sortie 3), Ted tranche.
 *
 * --liste (défaut) compte, donne dix exemples et le nombre de plantes publiques après, sans rien
 * écrire. Relancé, le script recalcule : une fiche qu'il avait masquée et qui a reçu un contenu (ou
 * n'est plus candidate) est démasquée, sa ligne archivée d'abord (archive_valeurs). --demasquer
 * retire toutes ses lignes (raison « C10 » ou « C2 »), archivées d'abord, et laisse celles d'un autre
 * script (C6 : n3-categories.mjs). --entre=MIN-MAX borne les fiches lues (essai, tests).
 */
import { lancer, ouvrir } from "./commun.mjs";
import { lireOptionsN2 } from "./n2-commun.mjs";
import { ORIGINE_N3 } from "./n3b-commun.mjs";
import { lireAnnexe } from "./n3-categories.mjs";
import { demasquer, lireMasques, masquer, tableDesMasques } from "./masques.mjs";
import { lireEntre } from "./n3-defauts.mjs";

export const NOTE_WIKIDATA = "Importé depuis Wikidata";
/** Les cultivars importés sans contenu relevés dans n2-a-examiner (brief du 17.12). */
export const CULTIVARS_N2 = [2010800, 2010801, 2010802, 2100364, 2100365];
export const PROBLEME_C2 = "rang taxonomique";
export const RAISONS = {
  C10: "C10 : importée de Wikidata, sans contenu (ni molécule, ni article, ni énoncé, ni recette, ni rattachement, ni variété, ni signature olfactive)",
  C2: "C2 : rang de classification (section, série, sous-genre), pas une espèce ; sans contenu",
  "C10 cultivar": "C10 : cultivar importé sans contenu (n2-a-examiner)",
};
/** Les marques des lignes que ce script pose (et peut retirer). */
const MIENNE = /^(C10|C2)\b/;
const TAILLE_LOT = 1000;

const enLots = liste => {
  const lots = [];
  for (let i = 0; i < liste.length; i += TAILLE_LOT) lots.push(liste.slice(i, i + TAILLE_LOT));
  return lots;
};

async function tableExiste(conn, table) {
  const [[r]] = await conn.query(
    "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
    [table]
  );
  return Number(r.n) > 0;
}

/**
 * Les sources de contenu : pour chaque fiche donnée, la requête rend les identifiants qui en ont.
 * `?` reçoit la liste des identifiants d'un lot.
 */
const SOURCES = [
  { nom: "molécule", table: "plant_molecules", sql: "SELECT DISTINCT plant_id AS id FROM plant_molecules WHERE plant_id IN (?)" },
  {
    nom: "article",
    table: "bibliography_entity_links",
    sql: "SELECT DISTINCT entity_id AS id FROM bibliography_entity_links WHERE entity_type = 'plant' AND entity_id IN (?)",
  },
  {
    nom: "littérature",
    table: "litterature_liens",
    sql: `SELECT DISTINCT plant_id AS id FROM litterature_liens WHERE plant_id IN (?) AND COALESCE(statut, '') <> 'retiré'
          UNION SELECT DISTINCT entite_id FROM litterature_liens WHERE entite_type IN ('plante', 'plant') AND entite_id IN (?) AND COALESCE(statut, '') <> 'retiré'`,
    deux: true,
  },
  {
    nom: "énoncé",
    table: "enonces",
    sql: `SELECT DISTINCT sujet_ref_id AS id FROM enonces WHERE sujet_type = 'Taxon' AND sujet_ref_id IN (?)
          UNION SELECT DISTINCT objet_ref_id FROM enonces WHERE objet_type = 'Taxon' AND objet_ref_id IN (?)`,
    deux: true,
  },
  {
    nom: "rattachement",
    table: "plante_rattachements",
    sql: "SELECT DISTINCT plant_id AS id FROM plante_rattachements WHERE plant_id IN (?) UNION SELECT DISTINCT espece_id FROM plante_rattachements WHERE espece_id IN (?)",
    deux: true,
  },
  { nom: "variété", table: "plant_varieties", sql: "SELECT DISTINCT plant_id AS id FROM plant_varieties WHERE plant_id IN (?)" },
  {
    nom: "signature olfactive",
    table: "plants",
    sql: "SELECT id FROM plants WHERE id IN (?) AND olfactive_signature IS NOT NULL AND TRIM(olfactive_signature) <> ''",
  },
  {
    nom: "recette",
    table: "cigarillo_recipe_ingredients",
    sql: "SELECT DISTINCT plant_id AS id FROM cigarillo_recipe_ingredients WHERE plant_id IN (?)",
  },
  {
    nom: "recette (matière)",
    table: "recette_raw_materials",
    sql: "SELECT DISTINCT rm.plant_id AS id FROM recette_raw_materials rr JOIN raw_materials rm ON rm.id = rr.raw_material_id WHERE rm.plant_id IN (?)",
  },
  { nom: "matière première", table: "raw_materials", sql: "SELECT DISTINCT plant_id AS id FROM raw_materials WHERE plant_id IN (?)" },
  { nom: "terroir", table: "plant_terroirs", sql: "SELECT DISTINCT plant_id AS id FROM plant_terroirs WHERE plant_id IN (?)" },
];

/** Map id → liste des contenus trouvés (seulement les fiches qui en ont). */
export async function contenusDe(conn, ids) {
  const contenus = new Map();
  if (!ids.length) return contenus;
  for (const source of SOURCES) {
    if (!(await tableExiste(conn, source.table))) continue;
    for (const lot of enLots(ids)) {
      const [lignes] = await conn.query(source.sql, source.deux ? [lot, lot] : [lot]);
      for (const l of lignes) {
        const id = Number(l.id);
        if (!Number.isSafeInteger(id)) continue;
        if (!contenus.has(id)) contenus.set(id, []);
        if (!contenus.get(id).includes(source.nom)) contenus.get(id).push(source.nom);
      }
    }
  }
  return contenus;
}

const dansEntre = (id, entre) => !entre || (id >= entre[0] && id <= entre[1]);

/** Les candidates : Map id → { id, nom, cle } (cle : C2, « C10 cultivar », C10). */
async function candidates(conn, { entre, annexe, cultivars }) {
  const liste = new Map();
  const [importees] = await conn.query(
    `SELECT id, name FROM plants WHERE notes LIKE ?${entre ? " AND id BETWEEN ? AND ?" : ""} ORDER BY id`,
    [`%${NOTE_WIKIDATA}%`, ...(entre ?? [])]
  );
  for (const l of importees) liste.set(Number(l.id), { id: Number(l.id), nom: l.name, cle: "C10" });

  const rangs = annexe
    .filter(l => String(l.type).trim() === "plante" && String(l["problème"] ?? "").trim().startsWith(PROBLEME_C2))
    .map(l => ({ id: Number(l.id), nom: l.nom }))
    .filter(l => Number.isSafeInteger(l.id) && dansEntre(l.id, entre));
  const voulus = [
    ...rangs.map(r => ({ ...r, cle: "C2" })),
    ...cultivars.filter(id => dansEntre(id, entre)).map(id => ({ id, nom: null, cle: "C10 cultivar" })),
  ];
  const absentes = [];
  if (voulus.length) {
    const [existantes] = await conn.query("SELECT id, name FROM plants WHERE id IN (?)", [voulus.map(v => v.id)]);
    const noms = new Map(existantes.map(l => [Number(l.id), l.name]));
    for (const v of voulus) {
      if (!noms.has(v.id)) {
        absentes.push(v);
        continue;
      }
      liste.set(v.id, { id: v.id, nom: noms.get(v.id), cle: v.cle });
    }
  }
  return { liste, absentes };
}

export async function executer({
  appliquer = false,
  demasquer: toutDemasquer = false,
  entre = null,
  annexe = null,
  cultivars = CULTIVARS_N2,
  conn: donnee = null,
} = {}) {
  const conn = donnee ?? (await ouvrir());
  try {
    if (!(await tableDesMasques(conn))) {
      throw new Error("La table plantes_masquees n'existe pas : jouer d'abord la migration 2026-12-19-lot-n3d-categories.sql.");
    }
    const lignesAnnexe = annexe ?? lireAnnexe();
    const { liste, absentes } = await candidates(conn, { entre, annexe: lignesAnnexe, cultivars });
    const masques = await lireMasques(conn);
    const miennes = [...masques]
      .filter(([id, m]) => MIENNE.test(String(m.raison ?? "")) && dansEntre(id, entre))
      .map(([id, m]) => ({ id, raison: m.raison }));

    const contenus = await contenusDe(conn, [...new Set([...liste.keys(), ...miennes.map(m => m.id)])]);

    const aMasquer = [];
    const dejaMasquees = [];
    const signales = absentes.map(a => ({ id: a.id, nom: a.nom, cle: a.cle, raison: "fiche absente de la base" }));
    if (!toutDemasquer) {
      for (const c of [...liste.values()].sort((a, b) => a.id - b.id)) {
        const contenu = contenus.get(c.id);
        if (contenu) {
          // Une fiche importée qui a un contenu reste publique, sans plus ; un rang ou un cultivar est signalé.
          if (c.cle !== "C10") signales.push({ ...c, raison: `a un contenu : ${contenu.join(", ")}` });
          continue;
        }
        if (masques.has(c.id)) dejaMasquees.push(c);
        else aMasquer.push({ ...c, raison: RAISONS[c.cle] });
      }
    }

    // À démasquer : toutes les lignes du script (--demasquer), ou celles dont la fiche a reçu un
    // contenu ou n'est plus candidate.
    const aDemasquer = miennes
      .filter(m => toutDemasquer || contenus.has(m.id) || !liste.has(m.id))
      .map(m => ({ id: m.id, raison: m.raison, contenu: contenus.get(m.id) ?? [] }))
      .sort((a, b) => a.id - b.id);

    let masquees = 0;
    let demasquees = 0;
    if (appliquer) {
      for (const d of aDemasquer) {
        const pourquoi = toutDemasquer
          ? "N3d, C10 : démasquée (--demasquer)"
          : d.contenu.length
            ? `N3d, C10 : démasquée, la fiche a maintenant un contenu (${d.contenu.join(", ")})`
            : "N3d, C10 : démasquée, la fiche n'est plus candidate";
        await conn.beginTransaction();
        try {
          await demasquer(conn, d.id, pourquoi, ORIGINE_N3);
          await conn.commit();
          demasquees += 1;
        } catch (erreur) {
          await conn.rollback();
          throw erreur;
        }
      }
      for (const m of aMasquer) if (await masquer(conn, m.id, m.raison, ORIGINE_N3)) masquees += 1;
    }

    const parRaison = {};
    for (const m of aMasquer) parRaison[m.cle] = (parRaison[m.cle] ?? 0) + 1;
    const [[{ plantes }]] = await conn.query("SELECT COUNT(*) AS plantes FROM plants");
    const toutes = appliquer ? (await lireMasques(conn)).size : masques.size;
    const comptes = {
      candidates: liste.size,
      aMasquer: aMasquer.length,
      masquees,
      dejaMasquees: dejaMasquees.length,
      aDemasquer: aDemasquer.length,
      demasquees,
      signales: signales.length,
      parRaison,
      plantes: Number(plantes),
      dejaMasqueesToutes: masques.size,
      plantesPubliquesApres: appliquer ? Number(plantes) - toutes : Number(plantes) - masques.size - aMasquer.length + aDemasquer.length,
    };
    return {
      entre,
      ecrit: appliquer,
      demasquer: toutDemasquer,
      comptes,
      exemples: aMasquer.slice(0, 10).map(m => ({ id: m.id, nom: m.nom, raison: m.raison })),
      aMasquer,
      aDemasquer,
      signales,
    };
  } finally {
    if (!donnee) await conn.end();
  }
}

export function decrire(r) {
  const c = r.comptes;
  const lignes = [
    `=== Fiches de taxon sans contenu (lot N3d, C10)${r.entre ? `, identifiants ${r.entre[0]} à ${r.entre[1]}` : ""} ===`,
    r.ecrit ? "Mode --appliquer : écrit." : "Mode --liste : rien n'est écrit.",
    "",
    `Plantes dans la base : ${c.plantes} ; déjà masquées (toutes raisons) : ${c.dejaMasqueesToutes}.`,
    `Candidates (importées de Wikidata, rangs C2, cultivars) : ${c.candidates}.`,
    `${r.ecrit ? "Masquées" : "À masquer"} : ${r.ecrit ? c.masquees : c.aMasquer}` +
      ` (C10 importées : ${c.parRaison.C10 ?? 0} ; C2 rangs : ${c.parRaison.C2 ?? 0} ; cultivars : ${c.parRaison["C10 cultivar"] ?? 0}).`,
    `Déjà masquées par ce script : ${c.dejaMasquees}.`,
    `${r.ecrit ? "Démasquées" : "À démasquer"}${r.demasquer ? " (--demasquer)" : " (contenu reçu ou plus candidate)"} : ${r.ecrit ? c.demasquees : c.aDemasquer}.`,
    `Plantes publiques après : ${c.plantesPubliquesApres}.`,
  ];
  if (r.exemples.length) {
    lignes.push("", "Exemples :");
    for (const e of r.exemples) lignes.push(`  ${e.id}\t${e.nom}\t${e.raison.split(" (")[0]}`);
  }
  if (r.aDemasquer.length) {
    lignes.push("", "À démasquer :");
    for (const d of r.aDemasquer.slice(0, 50)) lignes.push(`  ${d.id}\t${d.raison}${d.contenu.length ? `\tcontenu : ${d.contenu.join(", ")}` : ""}`);
    if (r.aDemasquer.length > 50) lignes.push(`  … et ${r.aDemasquer.length - 50} de plus (--json pour la liste).`);
  }
  if (r.signales.length) {
    lignes.push("", `Signalées, non masquées (${r.signales.length}) :`);
    for (const s of r.signales) lignes.push(`  ${s.id}\t${s.nom ?? ""}\t${s.cle}\t${s.raison}`);
  }
  return lignes.join("\n");
}

lancer(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const demasquerVoulu = argv.includes("--demasquer");
  const entreArg = argv.find(a => a.startsWith("--entre="));
  const o = lireOptionsN2(argv.filter(a => a !== "--demasquer" && !a.startsWith("--entre=")));
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const r = await executer({
    appliquer: o.appliquer,
    demasquer: demasquerVoulu,
    entre: entreArg ? lireEntre(entreArg.slice("--entre=".length)) : null,
  });
  console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
  return r.signales.length ? 3 : 0;
});

