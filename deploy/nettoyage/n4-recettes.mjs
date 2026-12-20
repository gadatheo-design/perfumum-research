#!/usr/bin/env node
/**
 * Lot N4a, 1.1 : recette ↔ molécule, une seule table (molecules_recettes). Décisions 1 et 2 de Ted.
 *
 *   node deploy/nettoyage/n4-recettes.mjs [--liste|--appliquer] [--json] [--entre=MIN-MAX]
 *
 * Trois tables disaient la même relation : molecules_recettes (gardée, lue par le site),
 * recette_molecules et molecule_recettes (vide le 20.12). Le script, en une transaction :
 *
 *  0. repère les proportions par défaut, sur l'état d'avant le script :
 *     - molecules_recettes : (30, 'cœur'), (15, 'tête'), (20, 'fond'), (1, sans rôle) ;
 *     - recette_molecules : 100 divisé par le nombre d'ingrédients écrits dans recettes.ingredients
 *       (texte coupé aux virgules, points-virgules et retours à la ligne), à moins de 1 près ;
 *  1. désaccords (même couple dans les deux tables, deux proportions différentes) :
 *     - celle de molecules_recettes est par défaut, l'autre non : la valeur de recette_molecules
 *       est écrite (une valeur égale, non par défaut, est simplement gardée) ;
 *     - aucune des deux n'est par défaut : la décision de Ted lue dans
 *       n4/n4-proportions-arbitrages.tsv (« en attente » : rien ; « vider » ;
 *       « molecules_recettes » : garder ; « recette_molecules » : l'écrire), si la base porte
 *       encore les deux valeurs de l'annexe (sinon : signalé, rien d'écrit) ; un désaccord absent
 *       de l'annexe est listé et laissé tel quel ;
 *  2. vide les proportions par défaut de molecules_recettes (le rôle reste), sauf celles qui
 *     reçoivent une valeur à l'étape 1 ;
 *  3. reporte dans molecules_recettes les couples de recette_molecules qui n'y sont pas :
 *     proportion vide si elle est par défaut ou déjà vide, sinon la valeur ; rôle 'tête'/'tete' →
 *     'tête', 'cœur'/'coeur' → 'cœur', 'fond'/'base' → 'fond', vide → vide, tout autre texte → vide
 *     et notes « rôle d'origine : <texte> » ; created_at d'origine ; provenance 'B' ;
 *  4. archive puis retire chaque ligne de recette_molecules. molecule_recettes : vide attendu ;
 *     une ligne qui y serait est listée, laissée telle quelle.
 *
 * Chaque ligne écrite ou retirée est d'abord copiée dans archive_valeurs (origine
 * « nettoyage-N4 »). Relancé après --appliquer : les couples de recette_molecules déjà traités
 * (dans l'archive) ne sont plus jamais relus, rien à faire.
 *
 * Un couple dont molecules_recettes n'a pas de proportion et dont recette_molecules en a une (non
 * par défaut) n'est pas un désaccord au sens du brief : il est listé (« valeur seulement dans
 * recette_molecules »), la valeur reste dans l'archive.
 *
 * --entre=MIN-MAX borne les recettes lues (essai sur une partie, tests).
 */
import { enTransaction, lancer, ouvrir } from "./commun.mjs";
import {
  ORIGINE_N4,
  aLaTable,
  archiverLigne,
  colonnes,
  compterPar,
  ecrireLigne,
  egales,
  lireAnnexeN4,
  lireOptionsN4,
  migrationN4,
  nombre,
  retirerLigne,
} from "./n4-commun.mjs";

export const ANNEXE_ARBITRAGES = "n4-proportions-arbitrages.tsv";
const RAISON = "N4a recettes";

/** Les proportions par défaut de molecules_recettes : (proportion, rôle). */
export const DEFAUTS_MOLECULES_RECETTES = [
  [30, "cœur"],
  [15, "tête"],
  [20, "fond"],
  [1, null],
];

/** La proportion de molecules_recettes est-elle une valeur par défaut ? */
export function estDefautMR(proportion, role) {
  const p = nombre(proportion);
  if (p === null) return false;
  const r = role === null || role === undefined || String(role).trim() === "" ? null : String(role);
  return DEFAUTS_MOLECULES_RECETTES.some(([v, ro]) => egales(p, v) && ro === r);
}

/** Les ingrédients écrits dans recettes.ingredients : coupés aux virgules, points-virgules, retours à la ligne. */
export function ingredientsDuTexte(texte) {
  return String(texte ?? "")
    .split(/[,;\r\n]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

/** La proportion de recette_molecules est-elle 100 / n (n ingrédients écrits), à moins de 1 près ? */
export function estDefautRM(proportion, ingredients) {
  const p = nombre(proportion);
  const n = ingredientsDuTexte(ingredients).length;
  if (p === null || n === 0) return false;
  return Math.abs(p - 100 / n) < 1;
}

/** Le rôle de recette_molecules (texte libre) → celui de molecules_recettes, et la note s'il se perd. */
export function roleReporte(texte) {
  const brut = texte === null || texte === undefined ? "" : String(texte).trim();
  if (!brut) return { role: null, note: null };
  const r = brut.toLowerCase();
  if (r === "tête" || r === "tete") return { role: "tête", note: null };
  if (r === "cœur" || r === "coeur") return { role: "cœur", note: null };
  if (r === "fond" || r === "base") return { role: "fond", note: null };
  return { role: null, note: `rôle d'origine : ${brut}` };
}

export const DECISIONS = ["en attente", "vider", "molecules_recettes", "recette_molecules"];

/** L'annexe des arbitrages : « recette|molécule » → { mr, rm, decision, ... }. */
export function lireArbitrages(lignes = lireAnnexeN4(ANNEXE_ARBITRAGES)) {
  const m = new Map();
  for (const l of lignes) {
    const decision = String(l["décision"] ?? "").trim();
    if (!DECISIONS.includes(decision)) throw new Error(`${ANNEXE_ARBITRAGES} : décision « ${decision} » inconnue (${DECISIONS.join(", ")})`);
    m.set(`${Number(l.recette)}|${Number(l["molécule"])}`, {
      recette: Number(l.recette),
      molecule: Number(l["molécule"]),
      nomRecette: l["nom de la recette"],
      nomMolecule: l["nom de la molécule"],
      mr: nombre(l.molecules_recettes),
      rm: nombre(l.recette_molecules),
      decision,
    });
  }
  return m;
}

const cle = (recette, molecule) => `${Number(recette)}|${Number(molecule)}`;

export async function executer({ appliquer = false, entre = null, conn: donnee = null, arbitrages = null } = {}) {
  const conn = donnee ?? (await ouvrir());
  try {
    const bornes = entre ? " WHERE recette_id BETWEEN ? AND ?" : "";
    const avecProvenance = await migrationN4(conn, "molecules_recettes");
    const decisions = arbitrages ?? lireArbitrages();

    const travail = async c => {
      const verrou = appliquer ? " FOR UPDATE" : "";
      const [mr] = await c.query(
        `SELECT id, molecule_id, recette_id, proportion, role, notes FROM molecules_recettes${bornes} ORDER BY id${verrou}`,
        entre ?? []
      );
      const aRM = await aLaTable(c, "recette_molecules");
      const [rm] = aRM
        ? await c.query(`SELECT id, recette_id, molecule_id, proportion, role, created_at FROM recette_molecules${bornes} ORDER BY id${verrou}`, entre ?? [])
        : [[]];
      const [mrc] = (await aLaTable(c, "molecule_recettes"))
        ? await c.query(`SELECT moleculeId AS molecule_id, recetteId AS recette_id FROM molecule_recettes${entre ? " WHERE recetteId BETWEEN ? AND ?" : ""}`, entre ?? [])
        : [[]];

      // Les couples de recette_molecules déjà traités par ce script (dans l'archive) : leur valeur
      // dans molecules_recettes a été décidée, elle ne se relit plus.
      const [deja] = await c.query(
        `SELECT JSON_EXTRACT(valeurs, '$.recette_id') AS recette_id, JSON_EXTRACT(valeurs, '$.molecule_id') AS molecule_id
           FROM archive_valeurs WHERE origine = ? AND table_nom = 'recette_molecules'`,
        [ORIGINE_N4]
      );
      const traites = new Set(deja.map(d => cle(d.recette_id, d.molecule_id)));

      // Les ingrédients des recettes de recette_molecules.
      const recettesRM = [...new Set(rm.map(r => Number(r.recette_id)))];
      const ingredients = new Map();
      if (recettesRM.length) {
        const [ing] = await c.query("SELECT id, ingredients FROM recettes WHERE id IN (?)", [recettesRM]);
        for (const i of ing) ingredients.set(Number(i.id), i.ingredients);
      }

      const parCoupleRM = new Map(rm.map(r => [cle(r.recette_id, r.molecule_id), r]));
      const parCoupleMR = new Map(mr.map(r => [cle(r.recette_id, r.molecule_id), r]));
      for (const r of rm) r.defaut = estDefautRM(r.proportion, ingredients.get(Number(r.recette_id)));
      for (const r of mr) r.defaut = estDefautMR(r.proportion, r.role);

      // Étape 1 : les couples communs.
      const communs = [];
      for (const m of mr) {
        const r = parCoupleRM.get(cle(m.recette_id, m.molecule_id));
        if (!r) continue;
        const pm = nombre(m.proportion);
        const pr = nombre(r.proportion);
        let cas;
        if (egales(pm, pr)) cas = m.defaut && !r.defaut && pm !== null ? "égales, valeur particulière gardée" : "égales";
        else if (pm === null) cas = "valeur seulement dans recette_molecules";
        else if (pr === null) cas = "valeur seulement dans molecules_recettes";
        else if (m.defaut && !r.defaut) cas = "molecules_recettes par défaut : valeur de recette_molecules écrite";
        else if (m.defaut && r.defaut) cas = "deux valeurs par défaut";
        else if (!m.defaut && r.defaut) cas = "recette_molecules par défaut : valeur de molecules_recettes gardée";
        else cas = "désaccord entre deux valeurs particulières";
        communs.push({ m, r, cas, pm, pr });
      }

      const ecritures = new Map(); // id de molecules_recettes → { avant, apres, motif }
      const garde = new Set(); // ids dont la valeur par défaut est gardée (étape 1)
      const arbitres = [];
      for (const x of communs) {
        const { m, r, cas } = x;
        if (cas === "molecules_recettes par défaut : valeur de recette_molecules écrite") {
          ecritures.set(Number(m.id), { avant: { proportion: m.proportion }, apres: { proportion: x.pr }, motif: `valeur de recette_molecules ${r.id} (${x.pr}) au lieu de la valeur par défaut ${x.pm}` });
        } else if (cas === "égales, valeur particulière gardée") {
          garde.add(Number(m.id));
        } else if (cas === "désaccord entre deux valeurs particulières") {
          const a = decisions.get(cle(m.recette_id, m.molecule_id));
          const ligne = { recette: Number(m.recette_id), molecule: Number(m.molecule_id), mr: x.pm, rm: x.pr, decision: a?.decision ?? null, etat: null };
          arbitres.push(ligne);
          if (!a) {
            ligne.etat = "absent de l'annexe : laissé tel quel";
          } else if (!egales(a.mr, x.pm) || !egales(a.rm, x.pr)) {
            ligne.etat = `valeurs changées depuis l'annexe (${a.mr} / ${a.rm}) : signalé, rien d'écrit`;
          } else if (a.decision === "en attente") {
            ligne.etat = "en attente : rien";
          } else if (a.decision === "vider") {
            ligne.etat = "vidée";
            ecritures.set(Number(m.id), { avant: { proportion: m.proportion }, apres: { proportion: null }, motif: `désaccord ${x.pm} / ${x.pr}, décision de Ted : vider` });
          } else if (a.decision === "recette_molecules") {
            ligne.etat = "valeur de recette_molecules écrite";
            ecritures.set(Number(m.id), { avant: { proportion: m.proportion }, apres: { proportion: x.pr }, motif: `désaccord ${x.pm} / ${x.pr}, décision de Ted : recette_molecules` });
          } else {
            ligne.etat = "valeur de molecules_recettes gardée";
          }
        }
      }

      // Étape 2 : les valeurs par défaut de molecules_recettes.
      const videes = [];
      for (const m of mr) {
        if (!m.defaut || ecritures.has(Number(m.id)) || garde.has(Number(m.id))) continue;
        if (traites.has(cle(m.recette_id, m.molecule_id))) continue;
        videes.push(m);
        ecritures.set(Number(m.id), { avant: { proportion: m.proportion }, apres: { proportion: null }, motif: `proportion par défaut (${nombre(m.proportion)}, ${m.role ?? "sans rôle"}) vidée` });
      }

      // Étape 3 : les couples de recette_molecules absents de molecules_recettes.
      const reports = [];
      for (const r of rm) {
        if (parCoupleMR.has(cle(r.recette_id, r.molecule_id))) continue;
        const p = nombre(r.proportion);
        const { role, note } = roleReporte(r.role);
        reports.push({
          source: r,
          proportion: p === null || r.defaut ? null : p,
          origineProportion: p === null ? "vide" : r.defaut ? "par défaut" : "valeur",
          role,
          note,
          origineRole: r.role === null || String(r.role).trim() === "" ? "vide" : note ? "autre texte" : role,
        });
      }

      // Écritures.
      if (appliquer) {
        for (const [id, e] of ecritures) await ecrireLigne(c, "molecules_recettes", id, e.avant, e.apres, `${RAISON} : ${e.motif}`);
        for (const x of reports) {
          const r = x.source;
          const cols = ["molecule_id", "recette_id", "proportion", "role", "notes", "created_at"];
          const vals = [r.molecule_id, r.recette_id, x.proportion, x.role, x.note, r.created_at];
          if (avecProvenance) {
            cols.push("provenance");
            vals.push("B");
          }
          await c.query(`INSERT INTO molecules_recettes (${cols.map(k => `\`${k}\``).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, vals);
        }
        for (const r of rm) {
          const dans = parCoupleMR.has(cle(r.recette_id, r.molecule_id)) ? "couple déjà dans molecules_recettes" : "couple reporté dans molecules_recettes";
          await retirerLigne(c, "recette_molecules", Number(r.id), `${RAISON} : une relation, une table (${dans})`);
        }
      }

      const avecProp = mr.filter(m => {
        const e = ecritures.get(Number(m.id));
        return (e ? e.apres.proportion : nombre(m.proportion)) !== null;
      }).length;
      return {
        molecules_recettes: {
          lignes: mr.length,
          recettes: new Set(mr.map(m => Number(m.recette_id))).size,
          defauts: compterPar(mr.filter(m => m.defaut), m => `${nombre(m.proportion)} ${m.role ?? "sans rôle"}`),
          defautsTotal: mr.filter(m => m.defaut).length,
          videes: videes.length,
          ecritesEtape1: [...ecritures.values()].filter(e => e.apres.proportion !== null).length,
          gardeesEtape1: garde.size,
        },
        recette_molecules: {
          lignes: rm.length,
          recettes: recettesRM.length,
          defauts: rm.filter(r => r.defaut).length,
          vides: rm.filter(r => nombre(r.proportion) === null).length,
          valeurs: rm.filter(r => !r.defaut && nombre(r.proportion) !== null).length,
          retirees: appliquer ? rm.length : 0,
        },
        molecule_recettes: { lignes: mrc.length, couples: mrc.map(x => cle(x.recette_id, x.molecule_id)) },
        communs: {
          total: communs.length,
          parCas: compterPar(communs, x => x.cas),
          seulementRM: communs.filter(x => x.cas === "valeur seulement dans recette_molecules").map(x => ({ recette: Number(x.m.recette_id), molecule: Number(x.m.molecule_id), rm: x.pr })),
        },
        arbitrages: arbitres,
        reports: {
          total: reports.length,
          proportion: compterPar(reports, x => x.origineProportion),
          role: compterPar(reports, x => x.origineRole),
          autresRoles: compterPar(reports.filter(x => x.note), x => String(x.source.role).trim()),
        },
        apres: {
          couples: mr.length + reports.length,
          avecProportion: avecProp + reports.filter(x => x.proportion !== null).length,
        },
        dejaTraites: traites.size,
        provenance: avecProvenance,
        ecrit: appliquer,
      };
    };

    return appliquer ? await enTransaction(conn, travail) : await travail(conn);
  } finally {
    if (!donnee) await conn.end();
  }
}

export function decrire(r) {
  const mr = r.molecules_recettes;
  const rm = r.recette_molecules;
  const out = [
    "=== Recette ↔ molécule : une seule table, molecules_recettes (lot N4a, 1.1) ===",
    "",
    `molecules_recettes : ${mr.lignes} lignes, ${mr.recettes} recettes. Proportions par défaut : ${mr.defautsTotal} (${Object.entries(mr.defauts).map(([k, n]) => `${k} : ${n}`).join(" ; ") || "aucune"}).`,
    `recette_molecules : ${rm.lignes} lignes, ${rm.recettes} recettes ; par défaut (100 / n ingrédients) ${rm.defauts}, vides ${rm.vides}, autres valeurs ${rm.valeurs}.`,
    `molecule_recettes : ${r.molecule_recettes.lignes} lignes${r.molecule_recettes.lignes ? ` — attendu : vide ; laissées telles quelles (${r.molecule_recettes.couples.slice(0, 10).join(", ")})` : ""}.`,
    r.dejaTraites ? `Couples de recette_molecules déjà traités (archive « ${ORIGINE_N4} ») : ${r.dejaTraites}, plus relus.` : "",
    "",
    `Étape 1 — couples dans les deux tables : ${r.communs.total}.`,
    ...Object.entries(r.communs.parCas).map(([cas, n]) => `  ${cas} : ${n}`),
  ];
  if (r.communs.seulementRM.length) {
    out.push("  Valeur seulement dans recette_molecules (laissée à l'archive ; à trancher) :");
    for (const x of r.communs.seulementRM) out.push(`    recette ${x.recette}, molécule ${x.molecule} : ${x.rm}`);
  }
  if (r.arbitrages.length) {
    out.push(`  Désaccords entre deux valeurs particulières (annexe ${ANNEXE_ARBITRAGES}) :`);
    for (const a of r.arbitrages) out.push(`    recette ${a.recette}, molécule ${a.molecule} : ${a.mr} / ${a.rm} — ${a.decision ?? "absent"} → ${a.etat}`);
  }
  out.push(
    "",
    `Étape 2 — proportions par défaut de molecules_recettes vidées : ${mr.videes} (le rôle reste) ; valeurs écrites à l'étape 1 : ${mr.ecritesEtape1} ; valeurs par défaut égales à une valeur particulière de recette_molecules, gardées : ${mr.gardeesEtape1}.`,
    "",
    `Étape 3 — couples reportés depuis recette_molecules : ${r.reports.total}.`,
    `  proportion : ${Object.entries(r.reports.proportion).map(([k, n]) => `${k} ${n}`).join(", ") || "—"} (par défaut ou vide → vide).`,
    `  rôle : ${Object.entries(r.reports.role).map(([k, n]) => `${k} ${n}`).join(", ") || "—"}.`
  );
  if (Object.keys(r.reports.autresRoles).length) {
    out.push(`  autres textes de rôle (rôle vide, notes « rôle d'origine : … ») : ${Object.entries(r.reports.autresRoles).map(([k, n]) => `« ${k} » ${n}`).join(", ")}.`);
  }
  out.push(
    "",
    `Étape 4 — lignes de recette_molecules archivées puis retirées : ${r.ecrit ? rm.retirees : `${rm.lignes} à retirer`}.`,
    "",
    `Après : ${r.apres.couples} couples dans molecules_recettes, dont ${r.apres.avecProportion} avec une proportion.`,
    r.provenance ? "" : "Migration du lot N4 non jouée : les couples reportés n'ont pas de colonne provenance.",
    r.ecrit ? `Écrit, en une transaction : chaque ligne écrite ou retirée d'abord archivée (archive_valeurs, origine « ${ORIGINE_N4} »).` : "Rien n'a été écrit (--appliquer pour écrire)."
  );
  return out.filter((l, i, t) => !(l === "" && t[i - 1] === "")).join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN4(process.argv.slice(2));
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const r = await executer({ appliquer: o.appliquer, entre: o.entre });
  console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
  return 0;
});
