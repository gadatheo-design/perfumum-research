#!/usr/bin/env node
/**
 * Lot L2 : les axes de recherche selon Ted.
 *
 *   1. ajoute l'axe AX11 « Art olfactif et installations » ;
 *   2. renomme en AX12 le second AX1, celui des « Variétés fantômes » ;
 *   3. range chaque thème (thematic_axes) sous son axe (research_axes),
 *      d'après le fichier de correspondance, dans la table theme_axe.
 *
 * CES DEUX POINTS ET LE FICHIER ATTENDENT LA VALIDATION DE TED. Le script ne
 * s'applique qu'après elle.
 *
 * UTILISATION — la base visée est celle de DATABASE_URL ; la migration du lot
 * L2 (deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted.sql) doit y
 * avoir été jouée.
 *
 *   node deploy/axes-ted.mjs [--liste]
 *       N'ÉCRIT RIEN. Affiche le plan : axe créé, axe renommé, thèmes rangés,
 *       thèmes qui restent à ranger, erreurs.
 *
 *   node deploy/axes-ted.mjs --appliquer
 *       Écrit le plan, dans une transaction. Refuse s'il porte une erreur.
 *       Avant de remplacer une valeur (axe renommé, thème rangé ailleurs), la
 *       ligne d'origine est copiée dans archive_valeurs. Rien n'est supprimé.
 *
 *   node deploy/axes-ted.mjs --modele
 *       N'ÉCRIT RIEN en base. Imprime un fichier de correspondance à remplir :
 *       les thèmes de la base, avec leur axe actuel s'ils en ont un.
 *
 * Option : --correspondance=<fichier> (défaut :
 * deploy/axes/correspondance-themes-axes.tsv).
 *
 * Le relancer est sans effet une fois tout en place.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const ORIGINE = "deploy/axes-ted.mjs";
export const FICHIER_PAR_DEFAUT = "deploy/axes/correspondance-themes-axes.tsv";

/** L'axe à créer. Nom donné par le brief ; le reste est à revoir avec Ted. */
export const AX11 = Object.freeze({
  code: "AX11",
  axis_code: "AX11",
  name: "Art olfactif et installations",
  short_name: "Art olfactif",
  emoji: "🎨",
  description: "Axe ajouté au lot L2 d'après les sources de Ted. Description à écrire.",
  color: "#6366f1",
});

const RENOMMAGE = { de: "AX1", vers: "AX12", nom: "varietes fantomes" };

const normaliser = texte =>
  String(texte ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

export function parseArgs(argv) {
  const options = { appliquer: false, modele: false, correspondance: FICHIER_PAR_DEFAUT, inconnus: [] };
  for (const arg of argv) {
    if (arg === "--appliquer") options.appliquer = true;
    else if (arg === "--liste") options.appliquer = false;
    else if (arg === "--modele") options.modele = true;
    else if (arg.startsWith("--correspondance=")) options.correspondance = arg.slice("--correspondance=".length);
    else options.inconnus.push(arg);
  }
  return options;
}

const ENTETE = ["theme_code", "theme_nom", "axe_code"];

/** Lit le fichier TSV. Lignes « # » et vides ignorées ; axe vide = à remplir. */
export function lireCorrespondance(texte) {
  const lignes = String(texte).split(/\r?\n/);
  const resultat = [];
  let entete = null;
  lignes.forEach((brute, index) => {
    if (!brute.trim() || brute.trimStart().startsWith("#")) return;
    const cellules = brute.split("\t").map(c => c.trim());
    if (!entete) {
      if (ENTETE.some((nom, i) => cellules[i] !== nom)) {
        throw new Error(`en-tête attendu : ${ENTETE.join(" ⇥ ")} (ligne ${index + 1})`);
      }
      entete = cellules;
      return;
    }
    resultat.push({ ligne: index + 1, themeCode: cellules[0], axeCode: cellules[2] || null });
  });
  if (!entete) throw new Error(`en-tête attendu : ${ENTETE.join(" ⇥ ")} (fichier vide)`);
  return resultat;
}

/**
 * Calcule le plan, sans rien écrire.
 * etat : { axes: [{id, code, axis_code, name}], themes: [{id, axis_code, name}],
 *          themeAxe: [{id, thematic_axis_id, research_axis_id, …}] }
 */
export function planifier(etat, correspondance) {
  const actions = [];
  const erreurs = [];
  // Axes tels qu'ils seront après les deux premiers changements.
  const virtuels = etat.axes.map(a => ({ ...a }));

  // 1. AX11
  const ax11 = etat.axes.filter(a => a.code === AX11.code || a.axis_code === AX11.axis_code);
  if (ax11.length === 0) {
    actions.push({ type: "creer_axe", valeurs: AX11 });
    virtuels.push({ id: null, code: AX11.code, axis_code: AX11.axis_code, name: AX11.name });
  } else if (!ax11.every(a => normaliser(a.name) === normaliser(AX11.name))) {
    const autre = ax11.find(a => normaliser(a.name) !== normaliser(AX11.name));
    erreurs.push(`AX11 existe déjà sous le nom « ${autre.name} » (id ${autre.id}) : à trancher avec Ted`);
  }

  // 2. Le second AX1 → AX12
  const ax1 = etat.axes.filter(a => a.code === RENOMMAGE.de || a.axis_code === RENOMMAGE.de);
  if (ax1.length > 1) {
    const fantomes = ax1.filter(a => normaliser(a.name).includes(RENOMMAGE.nom));
    if (fantomes.length !== 1) {
      erreurs.push(
        `deux axes portent ${RENOMMAGE.de} et aucun n'est « Variétés fantômes » (ids ${ax1.map(a => a.id).join(", ")}) : à trancher avec Ted`
      );
    } else {
      const cible = fantomes[0];
      const pris = etat.axes.find(a => a.id !== cible.id && (a.code === RENOMMAGE.vers || a.axis_code === RENOMMAGE.vers));
      if (pris) {
        erreurs.push(`${RENOMMAGE.vers} est déjà pris par « ${pris.name} » (id ${pris.id}) : le second ${RENOMMAGE.de} ne peut pas y être renommé`);
      } else {
        actions.push({
          type: "renommer_axe",
          id: cible.id,
          avant: { code: cible.code, axis_code: cible.axis_code },
          apres: { code: RENOMMAGE.vers, axis_code: RENOMMAGE.vers },
          nom: cible.name,
        });
        const v = virtuels.find(a => a.id === cible.id);
        v.code = RENOMMAGE.vers;
        v.axis_code = RENOMMAGE.vers;
      }
    }
  }

  // 3. Thèmes
  const trouverAxe = code => {
    const parCode = virtuels.filter(a => a.code === code);
    if (parCode.length === 1) return { axe: parCode[0] };
    const parAxisCode = virtuels.filter(a => a.axis_code === code);
    if (parCode.length === 0 && parAxisCode.length === 1) return { axe: parAxisCode[0] };
    if (parCode.length === 0 && parAxisCode.length === 0) return { erreur: `axe « ${code} » inconnu` };
    return { erreur: `axe « ${code} » ambigu (ids ${[...parCode, ...parAxisCode].map(a => a.id).join(", ")})` };
  };
  const vus = new Map();
  const ranges = new Set();
  for (const ligne of correspondance) {
    const theme = etat.themes.find(t => t.axis_code === ligne.themeCode);
    if (!theme) {
      erreurs.push(`ligne ${ligne.ligne} : thème « ${ligne.themeCode} » inconnu`);
      continue;
    }
    if (vus.has(ligne.themeCode)) {
      erreurs.push(`ligne ${ligne.ligne} : thème « ${ligne.themeCode} » déjà rangé ligne ${vus.get(ligne.themeCode)}`);
      continue;
    }
    vus.set(ligne.themeCode, ligne.ligne);
    if (!ligne.axeCode) continue;
    const { axe, erreur } = trouverAxe(ligne.axeCode);
    if (erreur) {
      erreurs.push(`ligne ${ligne.ligne} : ${erreur}`);
      continue;
    }
    ranges.add(theme.id);
    const avant = etat.themeAxe.find(r => r.thematic_axis_id === theme.id) ?? null;
    if (avant && axe.id !== null && avant.research_axis_id === axe.id) continue;
    actions.push({ type: "ranger_theme", themeId: theme.id, themeCode: theme.axis_code, axeCode: ligne.axeCode, avant });
  }
  const nonRanges = etat.themes
    .filter(t => !ranges.has(t.id) && !etat.themeAxe.some(r => r.thematic_axis_id === t.id))
    .map(t => t.axis_code);

  return { actions, erreurs, nonRanges };
}

export async function lireEtat(conn) {
  const [axes] = await conn.query("SELECT id, code, axis_code, name FROM research_axes ORDER BY id");
  const [themes] = await conn.query("SELECT id, axis_code, name FROM thematic_axes ORDER BY id");
  const [themeAxe] = await conn.query("SELECT * FROM theme_axe ORDER BY id");
  return { axes, themes, themeAxe };
}

async function archiver(conn, table, ligne, raison) {
  await conn.query(
    "INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine) VALUES (?, ?, ?, ?, ?)",
    [table, ligne.id, JSON.stringify(ligne), raison, ORIGINE]
  );
}

/** Écrit le plan dans une transaction. */
export async function appliquer(conn, plan, { source = FICHIER_PAR_DEFAUT } = {}) {
  if (plan.erreurs.length) throw new Error(`Plan refusé :\n  ${plan.erreurs.join("\n  ")}`);
  await conn.beginTransaction();
  try {
    for (const action of plan.actions) {
      if (action.type === "creer_axe") {
        const v = action.valeurs;
        const [[{ ordre }]] = await conn.query("SELECT COALESCE(MAX(sort_order), 0) + 1 AS ordre FROM research_axes");
        await conn.query(
          `INSERT INTO research_axes (code, axis_code, name, short_name, emoji, description, color, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [v.code, v.axis_code, v.name, v.short_name, v.emoji, v.description, v.color, ordre]
        );
      } else if (action.type === "renommer_axe") {
        const [[ligne]] = await conn.query("SELECT * FROM research_axes WHERE id = ? FOR UPDATE", [action.id]);
        await archiver(conn, "research_axes", ligne, `${action.avant.code} renommé ${action.apres.code} (lot L2)`);
        await conn.query("UPDATE research_axes SET code = ?, axis_code = ? WHERE id = ?", [
          action.apres.code,
          action.apres.axis_code,
          action.id,
        ]);
      } else if (action.type === "ranger_theme") {
        const [axes] = await conn.query("SELECT id FROM research_axes WHERE code = ?", [action.axeCode]);
        const [parAxisCode] = axes.length ? [axes] : await conn.query("SELECT id FROM research_axes WHERE axis_code = ?", [action.axeCode]);
        if (parAxisCode.length !== 1) throw new Error(`axe « ${action.axeCode} » introuvable ou ambigu au moment d'écrire`);
        const axeId = parAxisCode[0].id;
        if (action.avant) {
          const [[ligne]] = await conn.query("SELECT * FROM theme_axe WHERE id = ? FOR UPDATE", [action.avant.id]);
          await archiver(conn, "theme_axe", ligne, `thème ${action.themeCode} rangé sous ${action.axeCode} (lot L2)`);
          await conn.query("UPDATE theme_axe SET research_axis_id = ?, source = ? WHERE id = ?", [axeId, source, action.avant.id]);
        } else {
          await conn.query("INSERT INTO theme_axe (thematic_axis_id, research_axis_id, source) VALUES (?, ?, ?)", [
            action.themeId,
            axeId,
            source,
          ]);
        }
      }
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  }
}

/** Lit l'état, calcule le plan, l'écrit si demandé. */
export async function executer(conn, texteCorrespondance, { appliquer: ecrire = false, source = FICHIER_PAR_DEFAUT } = {}) {
  const plan = planifier(await lireEtat(conn), lireCorrespondance(texteCorrespondance));
  if (ecrire) await appliquer(conn, plan, { source });
  return { plan, ecrit: ecrire };
}

export function decrire(plan) {
  const lignes = [];
  for (const a of plan.actions) {
    if (a.type === "creer_axe") lignes.push(`+ axe ${a.valeurs.code} « ${a.valeurs.name} »`);
    if (a.type === "renommer_axe") lignes.push(`~ axe id ${a.id} « ${a.nom} » : ${a.avant.code}/${a.avant.axis_code} → ${a.apres.code}/${a.apres.axis_code}`);
    if (a.type === "ranger_theme") lignes.push(`${a.avant ? "~" : "+"} thème ${a.themeCode} → ${a.axeCode}${a.avant ? ` (était l'axe id ${a.avant.research_axis_id})` : ""}`);
  }
  if (!plan.actions.length) lignes.push("Rien à faire.");
  if (plan.nonRanges.length) lignes.push(`Thèmes encore sans axe (${plan.nonRanges.length}) : ${plan.nonRanges.join(", ")}`);
  if (plan.erreurs.length) lignes.push(`ERREURS (${plan.erreurs.length}) :`, ...plan.erreurs.map(e => `  ${e}`));
  return lignes.join("\n");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.inconnus.length) {
    console.error(`Options inconnues : ${options.inconnus.join(" ")}`);
    process.exit(2);
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL manquant.");
    process.exit(2);
  }
  const mysql = (await import("mysql2/promise")).default;
  const conn = await mysql.createConnection({ uri: url });
  try {
    if (options.modele) {
      const etat = await lireEtat(conn);
      const axeDe = id => etat.axes.find(a => a.id === id);
      console.log("# Correspondance thème → axe (lot L2). À faire valider par Ted.");
      console.log("# Une ligne par thème ; axe_code vide = pas encore rangé.");
      console.log(ENTETE.join("\t") + "\tremarque");
      for (const t of etat.themes) {
        const r = etat.themeAxe.find(x => x.thematic_axis_id === t.id);
        console.log([t.axis_code, t.name, r ? axeDe(r.research_axis_id)?.code ?? "" : "", ""].join("\t"));
      }
      return;
    }
    const fichier = path.resolve(options.correspondance);
    const texte = readFileSync(fichier, "utf8");
    const { plan } = await executer(conn, texte, { appliquer: false });
    console.log(decrire(plan));
    if (options.appliquer) {
      await appliquer(conn, plan, { source: path.basename(fichier) });
      console.log(`Écrit (${plan.actions.length} changement(s)). Valeurs remplacées archivées dans archive_valeurs (origine « ${ORIGINE} »).`);
    } else {
      console.log("\nRien n'a été écrit. Relancer avec --appliquer pour écrire.");
    }
  } finally {
    await conn.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch(error => {
    console.error(error.message ?? error);
    process.exit(1);
  });
}
