#!/usr/bin/env node
/**
 * Lot N5a, partie B : ce qui a été posé sans source. Huit familles, chacune dans sa transaction.
 *
 *   essais          lignes d'essai : leaf_economies (sample_id « TEST-IMG… »), curated_journeys
 *                   (code « TEST-JOURNEY… »), refusées si une autre table les désigne
 *   fragments       text_fragments dont le manuscrit est absent de perfumum_manuscripts
 *   manuscrits      seize manuscrits de perfumum_manuscripts, par leur code, refusés si un
 *                   fragment les désigne
 *   non-verifie     ce qui reste : fragments « confirmed » passés « hypothetical », et la phrase
 *                   « Non vérifié contre une édition » en tête des notes (fragments et manuscrits)
 *   liens-recettes  molecules_recettes posés par d'anciens boutons (notes « auto-liaison »,
 *                   « auto-générée », « automatique »)
 *   liens-matieres  recette_raw_materials, même règle
 *   couples-famille plant_molecules « auto-liaison » (d'après la famille botanique) sans source
 *                   ni lien de littérature non rejeté ; ne part qu'avec --famille=couples-famille
 *   iupac-smiles    molecules.iupac_name qui porte un SMILES, vidé
 *
 * Usage (Shell de Render) :
 *   node deploy/nettoyage/n5-retraits.mjs [--famille=…] [--liste | --appliquer] [--json]
 * Sans --famille : toutes, sauf couples-famille. Rejouer ne fait rien. Une ligne qui n'est plus dans
 * l'état attendu est refusée et nommée ; rien n'est écrit pour elle. Code 3 si une ligne est refusée.
 */
import { archiverEtRetirer, enTransaction, lancer, lireStructure, nb, ouvrir, q } from "./commun.mjs";
import { archiverParId, borne, ligneFinale, lireOptionsN5, ORIGINE_N5A, sansAccents, vide } from "./n5-commun.mjs";

export const PHRASE_NON_VERIFIE = "Non vérifié contre une édition (lot N5a, 02.01.2027).";
export const FAMILLES = ["essais", "fragments", "manuscrits", "non-verifie", "liens-recettes", "liens-matieres", "couples-famille", "iupac-smiles"];
/** couples-famille, décidée par Ted le 02.01.2027 : elle ne part jamais avec les autres, son nom s'écrit en toutes lettres. */
export const SEULE = "couples-famille";

/** Sans --famille : toutes, sauf couples-famille. Une famille inconnue est une erreur. */
export function famillesDemandees(famille) {
  if (famille === null || famille === undefined) return FAMILLES.filter(f => f !== SEULE);
  if (!FAMILLES.includes(famille)) throw new Error(`famille « ${famille} » inconnue : ${FAMILLES.join(", ")}`);
  return [famille];
}

// ── B8 : reconnaître un SMILES ────────────────────────────────────────────────

const JETONS = "Cl|Br|Si|Se|Na|Li|Mg|Al|Ca|Fe|Zn|Cu|As|Co|Mn|Hg|[BCNOPSFIHK]|[bcnops]|[0-9]|[@+\\-\\[\\]()=#$%/\\\\.:*]";
/** La grammaire de la demande, telle quelle. */
export const GRAMMAIRE_SMILES = new RegExp(`^(?:${JETONS})+$`);
const JETON = new RegExp(JETONS, "y");
const ATOME = /^(?:Cl|Br|[BCNOPSFI]|[bcnops])$/;

/**
 * Une valeur est un SMILES si, espaces de bord ôtés, elle se lit en entier avec la grammaire et
 * compte au moins deux atomes (Cl, Br, ou une lettre de BCNOPSFI bcnops). Les jetons se lisent
 * dans l'ordre de la grammaire : « Cl » est le chlore, « Co » le cobalt (qui ne compte pas).
 */
export function estUnSmiles(valeur) {
  if (valeur === null || valeur === undefined) return false;
  const v = String(valeur).trim();
  if (!v || !GRAMMAIRE_SMILES.test(v)) return false;
  let atomes = 0;
  for (let i = 0; i < v.length; ) {
    JETON.lastIndex = i;
    const m = JETON.exec(v);
    if (!m) return false;
    if (ATOME.test(m[0])) atomes++;
    i += m[0].length;
  }
  return atomes >= 2;
}

// ── B5 à B7 : les marques des anciens boutons ─────────────────────────────────

/** Les marques, pliées (sans accents, en minuscules), dans l'ordre où elles sont comptées. */
export const MARQUES = ["auto-liaison", "auto-générée", "automatique"];
const MARQUES_PLIEES = MARQUES.map(sansAccents);

/**
 * La première marque que porte une note, ou null. La comparaison ne tient compte ni de la casse ni
 * des accents, comme un LIKE sur la colonne (utf8mb4_unicode_ci) : « auto-generee » compte.
 */
export function marqueDe(notes) {
  const n = sansAccents(notes);
  const i = MARQUES_PLIEES.findIndex(m => n.includes(m));
  return i < 0 ? null : MARQUES[i];
}

// ── Les familles ──────────────────────────────────────────────────────────────

const B3_CODES = [
  "MS_OTTOMAN_0001",
  "MS_ARAB_0002",
  "MS_PERS_0003",
  "MS_CHIN_0004",
  "MS_ITAL_0005",
  "MS_SPAN_0006",
  ...Array.from({ length: 10 }, (_, i) => `MS_${String(i + 1).padStart(4, "0")}`),
];
export const CODES_MANUSCRITS = B3_CODES;

const ESSAIS = [
  {
    table: "leaf_economies",
    colonne: "sample_id",
    prefixe: "TEST-IMG",
    designee: [
      ["leaf_economy_molecules", "leaf_economy_id"],
      ["sample_images", "leaf_economy_id"],
    ],
  },
  { table: "curated_journeys", colonne: "code", prefixe: "TEST-JOURNEY", designee: [["journey_items", "journey_id"]] },
];

const pourVerrou = v => (v ? " FOR UPDATE" : "");
const a = (ctx, table) => ctx.structure.has(table);

/**
 * Chaque famille : `planifier` lit ce qui est à écrire (verrouillé quand on écrit) et rend
 * { aEcrire, refusees, … } ; `ecrire` archive puis écrit, et rend le nombre de lignes écrites.
 */
const FAMILLE = {
  essais: {
    titre: "lignes d'essai",
    async planifier(conn, ctx, { verrou, entre }) {
      const retirer = [];
      const refusees = [];
      for (const e of ESSAIS) {
        if (!a(ctx, e.table)) continue;
        const b = borne(entre, "id");
        const [lues] = await conn.query(
          `SELECT id, ${q(e.colonne)} AS code FROM ${q(e.table)} WHERE CAST(${q(e.colonne)} AS BINARY) LIKE ?${b.sql} ORDER BY id${pourVerrou(verrou)}`,
          [`${e.prefixe}%`, ...b.params]
        );
        for (const l of lues) {
          const par = [];
          for (const [t, c] of e.designee) {
            if (!ctx.structure.get(t)?.includes(c)) continue;
            const [[{ n }]] = await conn.query(`SELECT COUNT(*) AS n FROM ${q(t)} WHERE ${q(c)} = ?`, [l.id]);
            if (Number(n)) par.push(`${t} (${nb(n)})`);
          }
          if (par.length) refusees.push({ table: e.table, id: Number(l.id), motif: `désignée par ${par.join(", ")}` });
          else retirer.push({ table: e.table, id: Number(l.id), code: String(l.code) });
        }
      }
      return { aEcrire: retirer.length, retirer, refusees };
    },
    async ecrire(conn, ctx, plan) {
      let n = 0;
      for (const e of ESSAIS) {
        const ids = plan.retirer.filter(l => l.table === e.table).map(l => l.id);
        if (!ids.length) continue;
        const r = await archiverEtRetirer(conn, {
          table: e.table,
          colonnes: ctx.structure.get(e.table),
          ligne: ["id"],
          where: "t.id IN (?)",
          params: [ids],
          raison: `N5a : ligne d'essai (${e.colonne} commence par « ${e.prefixe} »)`,
          origine: ORIGINE_N5A,
        });
        n += r.retirees;
      }
      return n;
    },
    decrire(f) {
      const L = [];
      for (const e of ESSAIS) {
        const l = f.retirer.filter(x => x.table === e.table);
        L.push(`  ${e.table} (${e.colonne} « ${e.prefixe}… ») : ${nb(l.length)} à retirer${l.length ? ` — ${l.map(x => x.id).join(", ")}` : ""}`);
      }
      return L;
    },
  },

  fragments: {
    titre: "fragments sans manuscrit",
    async planifier(conn, ctx, { verrou, entre }) {
      if (!a(ctx, "text_fragments") || !a(ctx, "perfumum_manuscripts")) return { aEcrire: 0, retirer: [], refusees: [] };
      const b = borne(entre, "f.id");
      const [lues] = await conn.query(
        `SELECT f.id, f.manuscript_id FROM text_fragments f
          WHERE NOT EXISTS (SELECT 1 FROM perfumum_manuscripts m WHERE m.manuscript_id = f.manuscript_id)${b.sql}
          ORDER BY f.id${pourVerrou(verrou)}`,
        b.params
      );
      const retirer = lues.map(l => ({ id: Number(l.id), manuscrit: String(l.manuscript_id) }));
      return { aEcrire: retirer.length, retirer, refusees: [] };
    },
    async ecrire(conn, ctx, plan) {
      if (!plan.retirer.length) return 0;
      const manuscrit = new Map(plan.retirer.map(l => [l.id, l.manuscrit]));
      const r = await archiverEtRetirer(conn, {
        table: "text_fragments",
        colonnes: ctx.structure.get("text_fragments"),
        ligne: ["id"],
        where: "t.id IN (?)",
        params: [plan.retirer.map(l => l.id)],
        raison: l => `N5a : fragment dont le manuscrit (${manuscrit.get(Number(l.id))}) est absent de perfumum_manuscripts`,
        origine: ORIGINE_N5A,
      });
      return r.retirees;
    },
    decrire: f => [`  text_fragments : ${nb(f.retirer.length)} à retirer${f.retirer.length ? ` — ${f.retirer.map(x => x.id).join(", ")}` : ""}`],
  },

  manuscrits: {
    titre: "manuscrits retirés par leur code",
    async planifier(conn, ctx, { verrou, entre, codes = CODES_MANUSCRITS }) {
      if (!a(ctx, "perfumum_manuscripts")) return { aEcrire: 0, retirer: [], refusees: [], absents: [...codes] };
      const b = borne(entre, "id");
      const [lues] = await conn.query(
        `SELECT id, manuscript_id FROM perfumum_manuscripts WHERE manuscript_id IN (?)${b.sql} ORDER BY id${pourVerrou(verrou)}`,
        [codes, ...b.params]
      );
      const retirer = [];
      const refusees = [];
      for (const l of lues) {
        const [[{ n }]] = a(ctx, "text_fragments")
          ? await conn.query("SELECT COUNT(*) AS n FROM text_fragments WHERE manuscript_id = ?", [l.manuscript_id])
          : [[{ n: 0 }]];
        if (Number(n)) refusees.push({ table: "perfumum_manuscripts", id: Number(l.id), code: String(l.manuscript_id), motif: `désigné par ${nb(n)} fragment(s) gardé(s)` });
        else retirer.push({ id: Number(l.id), code: String(l.manuscript_id) });
      }
      const lus = new Set(lues.map(l => String(l.manuscript_id)));
      return { aEcrire: retirer.length, retirer, refusees, absents: entre ? [] : codes.filter(c => !lus.has(c)) };
    },
    async ecrire(conn, ctx, plan) {
      if (!plan.retirer.length) return 0;
      const code = new Map(plan.retirer.map(l => [l.id, l.code]));
      const r = await archiverEtRetirer(conn, {
        table: "perfumum_manuscripts",
        colonnes: ctx.structure.get("perfumum_manuscripts"),
        ligne: ["id"],
        where: "t.id IN (?)",
        params: [plan.retirer.map(l => l.id)],
        raison: l => `N5a : manuscrit ${code.get(Number(l.id))} retiré (liste du lot, 02.01.2027)`,
        origine: ORIGINE_N5A,
      });
      return r.retirees;
    },
    decrire: f => [
      `  perfumum_manuscripts : ${nb(f.retirer.length)} à retirer${f.retirer.length ? ` — ${f.retirer.map(x => x.code).join(", ")}` : ""}`,
      ...(f.absents?.length ? [`  codes de la liste absents de la base (déjà retirés ?) : ${f.absents.join(", ")}`] : []),
    ],
  },

  "non-verifie": {
    titre: "fragments et manuscrits marqués « non vérifié »",
    async planifier(conn, ctx, { verrou, entre, codes = CODES_MANUSCRITS }) {
      const fragments = [];
      const manuscrits = [];
      const refusees = [];
      let deja = 0;
      if (a(ctx, "text_fragments") && a(ctx, "perfumum_manuscripts")) {
        const b = borne(entre, "f.id");
        const [lues] = await conn.query(
          `SELECT f.id, CAST(f.evidence_level AS CHAR) AS niveau, f.notes FROM text_fragments f
            WHERE EXISTS (SELECT 1 FROM perfumum_manuscripts m WHERE m.manuscript_id = f.manuscript_id)
              AND f.manuscript_id NOT IN (?)${b.sql}
            ORDER BY f.id${pourVerrou(verrou)}`,
          [codes, ...b.params]
        );
        for (const l of lues) {
          if (String(l.notes ?? "").startsWith(PHRASE_NON_VERIFIE)) deja++;
          else if (l.niveau !== "confirmed") refusees.push({ table: "text_fragments", id: Number(l.id), motif: `evidence_level « ${l.niveau ?? "vide"} », attendu « confirmed »` });
          else fragments.push({ id: Number(l.id), niveau: l.niveau, notes: l.notes });
        }
      }
      if (a(ctx, "perfumum_manuscripts")) {
        const b = borne(entre, "id");
        const [lues] = await conn.query(
          `SELECT id, notes FROM perfumum_manuscripts WHERE manuscript_id NOT IN (?)${b.sql} ORDER BY id${pourVerrou(verrou)}`,
          [codes, ...b.params]
        );
        for (const l of lues) {
          if (String(l.notes ?? "").startsWith(PHRASE_NON_VERIFIE)) deja++;
          else manuscrits.push({ id: Number(l.id), notes: l.notes });
        }
      }
      return { aEcrire: fragments.length + manuscrits.length, fragments, manuscrits, deja, refusees };
    },
    async ecrire(conn, ctx, plan) {
      const avecPhrase = notes => (vide(notes) ? PHRASE_NON_VERIFIE : `${PHRASE_NON_VERIFIE}\n${notes}`);
      let n = 0;
      for (const [table, lignes, raison] of [
        ["text_fragments", plan.fragments, "N5a : fragment non vérifié contre une édition (confirmed → hypothetical, phrase en tête des notes)"],
        ["perfumum_manuscripts", plan.manuscrits, "N5a : manuscrit non vérifié contre une édition (phrase en tête des notes)"],
      ]) {
        if (!lignes.length) continue;
        await archiverParId(conn, { table, colonnes: ctx.structure.get(table), ids: lignes.map(l => l.id), raison });
        for (const l of lignes) {
          const [r] =
            table === "text_fragments"
              ? await conn.query("UPDATE text_fragments SET evidence_level = 'hypothetical', notes = ? WHERE id = ? AND evidence_level = 'confirmed' AND notes <=> ?", [
                  avecPhrase(l.notes),
                  l.id,
                  l.notes,
                ])
              : await conn.query("UPDATE perfumum_manuscripts SET notes = ? WHERE id = ? AND notes <=> ?", [avecPhrase(l.notes), l.id, l.notes]);
          if (r.affectedRows !== 1) throw new Error(`${table} ${l.id} : la ligne a changé pendant l'écriture ; arrêt, rien n'est écrit.`);
          n++;
        }
      }
      return n;
    },
    decrire: f => [
      `  text_fragments : ${nb(f.fragments.length)} à marquer (confirmed → hypothetical, phrase en tête des notes)`,
      `  perfumum_manuscripts : ${nb(f.manuscrits.length)} à marquer (phrase en tête des notes)`,
      `  portent déjà la phrase : ${nb(f.deja)}`,
    ],
  },

  "liens-recettes": liensMarques({
    table: "molecules_recettes",
    titre: "liens recette–molécule posés par d'anciens boutons",
    champs: "molecule_id, recette_id",
  }),

  "liens-matieres": liensMarques({
    table: "recette_raw_materials",
    titre: "liens recette–matière posés par d'anciens boutons",
    champs: "raw_material_id, recette_id",
  }),

  "couples-famille": {
    titre: "couples plante–molécule attribués d'après la famille botanique (auto-liaison)",
    async planifier(conn, ctx, { verrou, entre }) {
      if (!a(ctx, "plant_molecules")) return { aEcrire: 0, retirer: [], gardesArticle: [], gardesSource: [], refusees: [] };
      const b = borne(entre, "pm.plant_id");
      const appuis = ctx.structure.get("litterature_liens")?.includes("entite_id2")
        ? `(SELECT GROUP_CONCAT(DISTINCT l.statut ORDER BY l.statut) FROM litterature_liens l
             WHERE l.entite_type = 'couple' AND l.entite_id = pm.plant_id AND l.entite_id2 = pm.molecule_id AND l.statut <> 'rejeté')`
        : "NULL";
      const [lues] = await conn.query(
        `SELECT pm.plant_id, pm.molecule_id, pm.source, pm.notes, ${appuis} AS appuis FROM plant_molecules pm
          WHERE LOWER(pm.notes) LIKE '%liaison%'${b.sql} ORDER BY pm.plant_id, pm.molecule_id${pourVerrou(verrou)}`,
        b.params
      );
      const retirer = [];
      const gardesArticle = [];
      const gardesSource = [];
      for (const l of lues) {
        if (!sansAccents(l.notes).includes("auto-liaison")) continue;
        const c = { plant_id: Number(l.plant_id), molecule_id: Number(l.molecule_id) };
        if (l.appuis) gardesArticle.push({ ...c, statuts: String(l.appuis) });
        else if (!vide(l.source)) gardesSource.push(c);
        else retirer.push(c);
      }
      return { aEcrire: retirer.length, retirer, gardesArticle, gardesSource, refusees: [] };
    },
    async ecrire(conn, ctx, plan) {
      let n = 0;
      for (let i = 0; i < plan.retirer.length; i += 200) {
        const paquet = plan.retirer.slice(i, i + 200);
        const r = await archiverEtRetirer(conn, {
          table: "plant_molecules",
          colonnes: ctx.structure.get("plant_molecules"),
          ligne: ["plant_id", "molecule_id"],
          where: paquet.map(() => "(t.plant_id = ? AND t.molecule_id = ?)").join(" OR "),
          params: paquet.flatMap(c => [c.plant_id, c.molecule_id]),
          raison: "N5a : couple attribué d'après la famille botanique (auto-liaison), sans source ni article",
          origine: ORIGINE_N5A,
        });
        n += r.retirees;
      }
      return n;
    },
    decrire(f) {
      const plantes = l => new Set(l.map(c => c.plant_id)).size;
      return [
        `  à retirer : ${nb(f.retirer.length)} couples, sur ${nb(plantes(f.retirer))} plantes`,
        `  gardés, un article les appuie : ${nb(f.gardesArticle.length)}${f.gardesArticle.length ? ` — ${f.gardesArticle.map(c => `${c.plant_id}–${c.molecule_id} (${c.statuts})`).join(", ")}` : ""}`,
        `  gardés, ils portent une source : ${nb(f.gardesSource.length)}${f.gardesSource.length ? ` — ${f.gardesSource.map(c => `${c.plant_id}–${c.molecule_id}`).join(", ")}` : ""}`,
      ];
    },
  },

  "iupac-smiles": {
    titre: "noms IUPAC qui portent un SMILES",
    async planifier(conn, ctx, { verrou, entre }) {
      if (!ctx.structure.get("molecules")?.includes("iupac_name")) return { aEcrire: 0, vider: [], exemplesVides: [], exemplesGardes: [], lus: 0, refusees: [] };
      const b = borne(entre, "id");
      const [lues] = await conn.query(
        `SELECT id, iupac_name FROM molecules WHERE iupac_name IS NOT NULL AND TRIM(iupac_name) <> ''${b.sql} ORDER BY id${pourVerrou(verrou)}`,
        b.params
      );
      const vider = [];
      const gardes = [];
      for (const l of lues) (estUnSmiles(l.iupac_name) ? vider : gardes).push({ id: Number(l.id), iupac_name: String(l.iupac_name) });
      return { aEcrire: vider.length, vider, lus: lues.length, exemplesVides: vider.slice(0, 10), exemplesGardes: gardes.slice(0, 10), refusees: [] };
    },
    async ecrire(conn, ctx, plan) {
      const ids = plan.vider.map(l => l.id);
      if (!ids.length) return 0;
      await archiverParId(conn, { table: "molecules", colonnes: ctx.structure.get("molecules"), ids, raison: "N5a : nom IUPAC vidé, il portait un SMILES (la colonne smiles est gardée)" });
      let n = 0;
      for (let i = 0; i < ids.length; i += 500) {
        const paquet = ids.slice(i, i + 500);
        const [r] = await conn.query("UPDATE molecules SET iupac_name = NULL WHERE id IN (?) AND iupac_name IS NOT NULL", [paquet]);
        if (r.affectedRows !== paquet.length) throw new Error(`molecules : ${paquet.length} noms à vider, ${r.affectedRows} vidés ; arrêt, rien n'est écrit.`);
        n += r.affectedRows;
      }
      return n;
    },
    decrire: f => [
      `  noms IUPAC lus : ${nb(f.lus)} ; à vider (SMILES) : ${nb(f.vider.length)} ; gardés : ${nb(f.lus - f.vider.length)}`,
      `  exemples vidés : ${f.exemplesVides.map(e => `${e.id} « ${e.iupac_name} »`).join(" ; ") || "aucun"}`,
      `  exemples gardés : ${f.exemplesGardes.map(e => `${e.id} « ${e.iupac_name} »`).join(" ; ") || "aucun"}`,
    ],
  },
};

/** B5, B6 : les liens d'une table de recettes dont les notes portent une marque d'ancien bouton. */
function liensMarques({ table, titre, champs }) {
  return {
    titre,
    async planifier(conn, ctx, { verrou, entre }) {
      if (!ctx.structure.get(table)?.includes("notes")) return { aEcrire: 0, retirer: [], parMarque: {}, refusees: [] };
      const b = borne(entre, "id");
      // Le LIKE ramasse large (en minuscules, quelle que soit la collation) ; la marque se vérifie ensuite.
      const [lues] = await conn.query(`SELECT id, ${champs}, notes FROM ${q(table)} WHERE LOWER(notes) LIKE '%auto%'${b.sql} ORDER BY id${pourVerrou(verrou)}`, b.params);
      const retirer = [];
      const parMarque = Object.fromEntries(MARQUES.map(m => [m, 0]));
      for (const l of lues) {
        const m = marqueDe(l.notes);
        if (!m) continue;
        parMarque[m]++;
        retirer.push({ id: Number(l.id), recette_id: Number(l.recette_id), marque: m });
      }
      const [[{ total, recettes }]] = await conn.query(`SELECT COUNT(*) AS total, COUNT(DISTINCT recette_id) AS recettes FROM ${q(table)}`);
      const retires = new Set(retirer.map(l => l.id));
      const [restantes] = await conn.query(`SELECT id, recette_id FROM ${q(table)}`);
      const recettesApres = new Set(restantes.filter(l => !retires.has(Number(l.id))).map(l => l.recette_id)).size;
      return { aEcrire: retirer.length, retirer, parMarque, total: Number(total), recettes: Number(recettes), recettesApres, refusees: [] };
    },
    async ecrire(conn, ctx, plan) {
      if (!plan.retirer.length) return 0;
      const marque = new Map(plan.retirer.map(l => [l.id, l.marque]));
      const r = await archiverEtRetirer(conn, {
        table,
        colonnes: ctx.structure.get(table),
        ligne: ["id"],
        where: "t.id IN (?)",
        params: [plan.retirer.map(l => l.id)],
        raison: l => `N5a : lien posé par un ancien bouton (notes « ${marque.get(Number(l.id))} »)`,
        origine: ORIGINE_N5A,
      });
      return r.retirees;
    },
    decrire: f => [
      `  ${table} : ${nb(f.retirer.length)} à retirer sur ${nb(f.total ?? 0)} (${MARQUES.map(m => `« ${m} » ${nb(f.parMarque[m] ?? 0)}`).join(", ")})`,
      `  après : ${nb((f.total ?? 0) - f.retirer.length)} lignes ; ${nb(f.recettesApres ?? 0)} recettes reliées au lieu de ${nb(f.recettes ?? 0)}`,
    ],
  };
}

// ── L'exécution ───────────────────────────────────────────────────────────────

/**
 * Lit (et écrit, si `appliquer`) les familles demandées, chacune dans sa transaction.
 * `entre` : [min, max], borne les identifiants lus (plant_molecules : plant_id).
 * `codes` : les codes des manuscrits (B3), pour les tests.
 */
export async function executer(conn, { familles = famillesDemandees(null), appliquer = false, entre = null, codes } = {}) {
  for (const f of familles) if (!FAMILLES.includes(f)) throw new Error(`famille « ${f} » inconnue`);
  const ctx = { structure: await lireStructure(conn) };
  const sortie = { appliquer, familles: [], aEcrire: 0, ecrites: 0, refusees: 0 };
  for (const nom of familles) {
    const fam = FAMILLE[nom];
    const opts = { entre, ...(codes ? { codes } : {}) };
    let plan;
    let ecrites = 0;
    if (appliquer) {
      await enTransaction(conn, async () => {
        plan = await fam.planifier(conn, ctx, { ...opts, verrou: true });
        ecrites = await fam.ecrire(conn, ctx, plan);
        if (ecrites !== plan.aEcrire) throw new Error(`${nom} : ${plan.aEcrire} lignes à écrire, ${ecrites} écrites ; arrêt, rien n'est écrit pour cette famille.`);
      });
    } else {
      plan = await fam.planifier(conn, ctx, { ...opts, verrou: false });
    }
    sortie.familles.push({ famille: nom, titre: fam.titre, ...plan, ecrites });
    sortie.aEcrire += plan.aEcrire;
    sortie.ecrites += ecrites;
    sortie.refusees += plan.refusees.length;
  }
  return sortie;
}

export function decrire(r) {
  const L = [r.appliquer ? "Mode --appliquer : chaque famille archive puis écrit, dans sa transaction." : "Mode --liste : rien n'est écrit (--appliquer pour écrire)."];
  for (const f of r.familles) {
    L.push("", `== ${f.famille} : ${f.titre} ==`, ...FAMILLE[f.famille].decrire(f));
    for (const x of f.refusees) L.push(`  REFUSÉE : ${x.table} ${x.id}${x.code ? ` (${x.code})` : ""} — ${x.motif}`);
    L.push(`  → ${nb(f.aEcrire)} à écrire, ${nb(f.ecrites)} écrites${f.refusees.length ? ` ; ${nb(f.refusees.length)} refusées` : ""}`);
  }
  L.push("", ligneFinale(r.aEcrire, r.ecrites));
  return L.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN5(process.argv.slice(2), { familles: FAMILLES });
  if (o.erreur) {
    console.error(o.erreur);
    return 2;
  }
  let familles;
  try {
    familles = famillesDemandees(o.famille);
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { familles, appliquer: o.appliquer, entre: o.entre });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return r.refusees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
