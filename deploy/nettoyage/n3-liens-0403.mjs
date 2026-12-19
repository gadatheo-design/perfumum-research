#!/usr/bin/env node
/**
 * Lot N3c : les liens article–plante posés en masse le 4 mars 2026 (annexe n3-lot-0403-articles.tsv).
 *
 *   node deploy/nettoyage/n3-liens-0403.mjs [--liste|--appliquer] [--json] [--fenetre=AAAA-MM-JJTHH:MM,AAAA-MM-JJTHH:MM]
 *
 * Le 04.03 entre 17 h 14 et 17 h 16, 10 113 liens « primary_source » ont été posés de 288 articles
 * vers des plantes (copie du 14.12). Décision de Ted (17.12) : les liens « plante » des 208 articles
 * « retirer » sont retirés ; ceux des 80 articles « garder » restent.
 *
 * Pour chaque article « retirer », les lignes de bibliography_entity_links (entity_type = 'plant')
 * posées dans la fenêtre (par défaut le 04.03 de 17 h 10 à 17 h 20, en temps universel : created_at
 * est un TIMESTAMP, comparé par UNIX_TIMESTAMP, quel que soit le fuseau de la session) sont
 * archivées dans archive_valeurs (origine « nettoyage-N3 » ; un identifiant au-delà d'un int va dans
 * ligne_cle) puis retirées, une transaction par article. Une ligne posée à une autre date est
 * signalée et laissée : elle vient d'ailleurs. --liste donne, article par article, les liens
 * « plante », ceux de la fenêtre, ceux d'une autre date, et les liens d'un autre type (molécules :
 * gardés), et la première et la dernière date vues : si elles ne tombent pas dans la fenêtre (un
 * autre fuseau), --fenetre la déplace.
 *
 * Les articles ne bougent pas, ni les liens vers une molécule, ni ceux des articles « garder ». La
 * colonne linked_plant_ids (texte JSON) des articles répète les mêmes liens : ce script n'y touche
 * pas, c'est le lot N4 (conversion du texte en liens). Relancé, il ne fait rien de plus.
 */
import { enTransaction, lancer, lireStructure, ouvrir, q } from "./commun.mjs";
import { annexe, lireOptionsN2, lireTsv } from "./n2-commun.mjs";
import { ORIGINE_N3 } from "./n3b-commun.mjs";

export const FICHIER = "n3-lot-0403-articles.tsv";
const TABLE = "bibliography_entity_links";

/** Une fenêtre « AAAA-MM-JJTHH:MM,AAAA-MM-JJTHH:MM » (temps universel) → { debut, fin } en secondes. */
export function lireFenetre(texte) {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?),(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?)$/.exec(String(texte ?? "").trim());
  const t = s => Date.parse(`${s.length === 16 ? `${s}:00` : s}Z`) / 1000;
  if (!m || !(t(m[1]) < t(m[2]))) throw new Error(`fenêtre « ${texte} » illisible : AAAA-MM-JJTHH:MM,AAAA-MM-JJTHH:MM (temps universel), début avant la fin`);
  return { debut: t(m[1]), fin: t(m[2]), texte: `${m[1].replace("T", " ")} – ${m[2].replace("T", " ")} UTC` };
}
export const FENETRE = lireFenetre("2026-03-04T17:10,2026-03-04T17:20");

export const lireDecisions = () => lireTsv(FICHIER, annexe("n3").dossier);

/** Une date en secondes → « AAAA-MM-JJ HH:MM:SS » (temps universel). */
const date = s => new Date(Number(s) * 1000).toISOString().replace("T", " ").slice(0, 19);
const enListe = n => Array(n).fill("?").join(", ");

/** Archive puis retire des liens (identifiants), une transaction ; tout ou rien. */
async function retirerLiens(conn, article, ids, raison) {
  const colonnes = (await lireStructure(conn)).get(TABLE);
  const valeurs = `JSON_OBJECT(${colonnes.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")})`;
  await enTransaction(conn, async c => {
    const [a] = await c.query(
      `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
       SELECT ?, IF(id BETWEEN -2147483648 AND 2147483647, id, NULL), IF(id BETWEEN -2147483648 AND 2147483647, NULL, JSON_OBJECT('id', id)), ${valeurs}, ?, ?
         FROM ${q(TABLE)} WHERE id IN (${enListe(ids.length)}) AND bibliography_id = ? AND entity_type = 'plant'`,
      [TABLE, String(raison).slice(0, 255), ORIGINE_N3, ...ids, article]
    );
    if (a.affectedRows !== ids.length) throw new Error(`article ${article} : ${a.affectedRows} liens archivés pour ${ids.length} ; arrêt (rien n'est retiré pour cet article).`);
    const [d] = await c.query(`DELETE FROM ${q(TABLE)} WHERE id IN (${enListe(ids.length)}) AND bibliography_id = ? AND entity_type = 'plant'`, [...ids, article]);
    if (d.affectedRows !== ids.length) throw new Error(`article ${article} : ${d.affectedRows} liens retirés pour ${ids.length} ; arrêt (rien n'est retiré pour cet article).`);
  });
}

export async function executer(conn, { appliquer = false, decisions = null, fenetre = FENETRE } = {}) {
  const sortie = { ecrit: false, fenetre: fenetre.texte, articles: [], periode: null, comptes: {} };
  let premiere = null;
  let derniere = null;
  for (const d of decisions ?? lireDecisions()) {
    const article = Number(d.article);
    const texte = String(d["décision de Ted"] ?? "").trim();
    const decision = /^retirer\b/i.test(texte) ? "retirer" : /^garder\b/i.test(texte) ? "garder" : null;
    const a = { article, titre: d.titre ?? null, decision, plantes: 0, dansFenetre: 0, horsFenetre: [], autresTypes: 0, retires: 0, etat: null, motif: null };
    sortie.articles.push(a);
    if (!Number.isInteger(article) || article <= 0) {
      Object.assign(a, { etat: "signalé", motif: `« ${d.article} » n'est pas un identifiant d'article` });
      continue;
    }
    if (!decision) {
      Object.assign(a, { etat: "signalé", motif: `décision « ${texte} » : ni « retirer » ni « garder »` });
      continue;
    }
    const [[fiche]] = await conn.query("SELECT id FROM bibliography_entries WHERE id = ?", [article]);
    if (!fiche) {
      const [[f]] = await conn.query("SELECT garde_id FROM fusions WHERE table_nom = 'bibliography_entries' AND absorbe_id = ?", [article]).catch(() => [[null]]);
      Object.assign(a, {
        etat: "signalé",
        motif: f ? `article absent : absorbé par ${f.garde_id} au lot N2 (ses liens y sont ; ils ne sont pas retirés ici)` : "article absent de bibliography_entries",
      });
      continue;
    }
    const [liens] = await conn.query(
      `SELECT id, entity_type, entity_id, UNIX_TIMESTAMP(created_at) AS t FROM ${q(TABLE)} WHERE bibliography_id = ? ORDER BY id`,
      [article]
    );
    const plantes = liens.filter(l => l.entity_type === "plant");
    a.plantes = plantes.length;
    a.autresTypes = liens.length - plantes.length;
    if (decision === "garder") {
      a.etat = "gardé";
      continue;
    }
    for (const l of plantes) {
      const t = Number(l.t);
      if (premiere === null || t < premiere) premiere = t;
      if (derniere === null || t > derniere) derniere = t;
    }
    const dans = plantes.filter(l => Number(l.t) >= fenetre.debut && Number(l.t) <= fenetre.fin);
    a.horsFenetre = plantes.filter(l => !dans.includes(l)).map(l => ({ lien: String(l.id), plante: Number(l.entity_id), date: date(l.t) }));
    a.dansFenetre = dans.length;
    if (!dans.length) {
      a.etat = a.horsFenetre.length ? "signalé" : "déjà";
      if (a.horsFenetre.length) a.motif = `${a.horsFenetre.length} lien(s) « plante » posé(s) hors de la fenêtre : laissé(s)`;
      continue;
    }
    if (!appliquer) {
      a.etat = "à retirer";
      continue;
    }
    await retirerLiens(conn, article, dans.map(l => String(l.id)), `N3c : lien article–plante du lot du 04.03 retiré (article ${article}, décision de Ted du 17.12)`);
    a.retires = dans.length;
    a.etat = "retiré";
    sortie.ecrit = true;
  }
  if (premiere !== null) sortie.periode = { debut: date(premiere), fin: date(derniere) };
  const somme = (liste, f) => liste.reduce((s, x) => s + f(x), 0);
  const ret = sortie.articles.filter(a => a.decision === "retirer");
  const gar = sortie.articles.filter(a => a.decision === "garder");
  sortie.comptes = {
    articlesRetirer: ret.length,
    articlesGarder: gar.length,
    liensARetirer: somme(ret.filter(a => a.etat === "à retirer"), a => a.dansFenetre),
    liensRetires: somme(ret, a => a.retires),
    liensGardes: somme(gar, a => a.plantes),
    horsFenetre: somme(ret, a => a.horsFenetre.length),
    autresTypes: somme(sortie.articles, a => a.autresTypes),
    signales: sortie.articles.filter(a => a.etat === "signalé" || a.horsFenetre.length).length,
  };
  return sortie;
}

export function decrire(r) {
  const out = [
    "=== Liens article–plante du 04.03 (n3-lot-0403-articles.tsv) ===",
    `Fenêtre : ${r.fenetre}. Liens « plante » des articles « retirer » vus du ${r.periode?.debut ?? "—"} au ${r.periode?.fin ?? "—"} (UTC).`,
    "article\tdécision\tliens plante\tdans la fenêtre\thors fenêtre\tautres types (gardés)\tétat\ttitre",
  ];
  for (const a of r.articles) {
    out.push(`${a.article}\t${a.decision ?? "?"}\t${a.plantes}\t${a.decision === "retirer" ? a.dansFenetre : "—"}\t${a.decision === "retirer" ? a.horsFenetre.length : "—"}\t${a.autresTypes}\t${a.etat}\t${a.titre ?? ""}`);
    if (a.motif) out.push(`    ${a.etat === "signalé" ? "SIGNALÉ" : "note"} : ${a.motif}`);
    for (const h of a.horsFenetre) out.push(`    hors fenêtre, laissé : lien ${h.lien} → plante ${h.plante}, posé le ${h.date} UTC`);
  }
  const c = r.comptes;
  out.push(
    `Total : ${c.articlesRetirer} articles « retirer », ${c.articlesGarder} « garder » ; ${c.liensRetires} liens retirés, ${c.liensARetirer} à retirer, ` +
      `${c.liensGardes} gardés (articles « garder »), ${c.horsFenetre} hors fenêtre (laissés), ${c.autresTypes} liens d'un autre type (gardés) ; ${c.signales} articles signalés.`
  );
  out.push("linked_plant_ids (texte JSON des articles) n'est pas touché : lot N4.");
  out.push(r.ecrit ? `Écrit : chaque lien archivé d'abord (archive_valeurs, origine « ${ORIGINE_N3} »).` : "Rien n'a été écrit.");
  return out.join("\n");
}

lancer(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const f = argv.find(a => a.startsWith("--fenetre="));
  const o = lireOptionsN2(argv.filter(a => a !== f));
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const fenetre = f ? lireFenetre(f.slice("--fenetre=".length)) : FENETRE;
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer, fenetre });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return r.comptes.signales ? 3 : 0;
  } finally {
    await conn.end();
  }
});
