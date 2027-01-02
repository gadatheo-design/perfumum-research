#!/usr/bin/env node
/**
 * Lot N5a, partie E : un énoncé relié à une matière quand son texte nomme l'espèce.
 *
 * Des ponts acceptés (rapprochements_proposes : objet_table « enonces », cible_type « Taxon »,
 * statut « Acceptée ») visent une fiche de nature « matière » : ils datent d'avant les fiches
 * d'espèce. Pour chacun, l'espèce est celle de plante_rattachements (type « matiere_de »). Si le
 * texte du champ (sujet ou objet), plié, est le binôme de l'espèce ou le contient en mots entiers
 * (genre et épithète, sans auteur), le script écrit une proposition « Candidate » vers l'espèce,
 * méthode « espèce de la matière », avec pour indice les deux identifiants. Rien n'est écrit si une
 * ligne existe déjà pour ce champ et cette espèce, quel que soit son statut. Une espèce masquée
 * n'est jamais proposée.
 *
 * Le pont accepté vers la matière ne bouge pas ; enonces.sujet_ref_id et objet_ref_id non plus. Ted
 * décide dans /admin/sources/rapprochements. Le texte des énoncés n'est jamais imprimé : le journal
 * ne donne que des identifiants et le binôme.
 *
 * Usage (Shell de Render) :
 *   node deploy/nettoyage/n5-especes-enonces.mjs [--liste | --appliquer] [--json]
 */
import { enTransaction, lancer, lireStructure, nb, ouvrir } from "./commun.mjs";
import { nomSansAuteur } from "./n3b-commun.mjs";
import { borne, ligneFinale, lireOptionsN5, plier, vide } from "./n5-commun.mjs";

export const METHODE = "espèce de la matière";

/** « x » entre le genre et l'épithète d'un hybride s'enlève, comme « × » (que le pli change en espace). */
const sansCroix = texte => ` ${texte} `.replace(/ x (?=\S)/g, " ").trim();

/** Genre et épithète, sans auteur, pliés ; null s'il n'y a pas deux mots. */
export function binome(nom) {
  if (vide(nom)) return null;
  const mots = sansCroix(plier(nomSansAuteur(nom))).split(" ").filter(Boolean);
  return mots.length >= 2 ? `${mots[0]} ${mots[1]}` : null;
}

/** « exact » si le texte plié est le binôme, « contenu » s'il le contient en mots entiers, sinon null. */
export function nomme(texte, bin) {
  if (vide(texte) || !bin) return null;
  const t = sansCroix(plier(texte));
  if (t === bin) return "exact";
  return ` ${t} `.includes(` ${bin} `) ? "contenu" : null;
}

const libelleDePlante = p => (p.latin_name ? `${p.name} (${p.latin_name})` : String(p.name ?? ""));

async function planifier(conn, { entre, masquees }) {
  const b = borne(entre, "r.objet_id");
  const [ponts] = await conn.query(
    `SELECT r.id AS pont, r.objet_id AS enonce, r.champ, r.cible_id AS matiere, e.sujet, e.objet
       FROM rapprochements_proposes r
       JOIN plants p ON p.id = r.cible_id
       JOIN enonces e ON e.id = r.objet_id
      WHERE r.objet_table = 'enonces' AND r.cible_type = 'Taxon' AND r.statut = 'Acceptée'
        AND r.champ IN ('sujet', 'objet') AND CAST(p.nature AS CHAR) = ?${b.sql}
      ORDER BY r.objet_id, r.champ, r.id`,
    ["matière", ...b.params]
  );
  const sortie = { ponts: ponts.length, propositions: [], dejaPresentes: [], laisses: [] };
  for (const p of ponts) {
    const base = { enonce: Number(p.enonce), champ: String(p.champ), pont: Number(p.pont), matiere: Number(p.matiere) };
    const laisser = motif => sortie.laisses.push({ ...base, motif });
    const [especes] = await conn.query("SELECT espece_id FROM plante_rattachements WHERE plant_id = ? AND type = 'matiere_de'", [base.matiere]);
    if (especes.length !== 1) {
      laisser(especes.length ? `${especes.length} espèces rattachées à la matière` : "aucune espèce rattachée à la matière");
      continue;
    }
    const espece = Number(especes[0].espece_id);
    const [[fiche]] = await conn.query("SELECT id, name, latin_name FROM plants WHERE id = ?", [espece]);
    if (!fiche) {
      laisser(`l'espèce ${espece} n'existe pas`);
      continue;
    }
    if (masquees) {
      const [[m]] = await conn.query("SELECT plant_id FROM plantes_masquees WHERE plant_id = ?", [espece]);
      if (m) {
        laisser(`l'espèce ${espece} est masquée`);
        continue;
      }
    }
    const bin = binome(fiche.latin_name);
    if (!bin) {
      laisser(`l'espèce ${espece} n'a pas de binôme dans latin_name`);
      continue;
    }
    const comment = nomme(base.champ === "sujet" ? p.sujet : p.objet, bin);
    if (!comment) {
      laisser(`le texte du champ ne nomme pas l'espèce ${espece} (${bin})`);
      continue;
    }
    const cle = `plants:${espece}`;
    const [[deja]] = await conn.query(
      `SELECT id, statut FROM rapprochements_proposes
        WHERE objet_table = 'enonces' AND objet_id = ? AND champ = ? AND (cible_cle = ? OR (cible_type = 'Taxon' AND cible_id = ?))
        ORDER BY id LIMIT 1`,
      [base.enonce, base.champ, cle, espece]
    );
    const l = { ...base, espece, binome: bin, comment, cle, libelle: libelleDePlante(fiche) };
    if (deja) sortie.dejaPresentes.push({ ...l, ligne: Number(deja.id), statut: String(deja.statut) });
    else sortie.propositions.push(l);
  }
  return sortie;
}

/** `entre` : [min, max], borne les énoncés lus (tests). */
export async function executer(conn, { appliquer = false, entre = null } = {}) {
  const structure = await lireStructure(conn);
  const opts = { entre, masquees: structure.has("plantes_masquees") };
  let ecrites = 0;
  let plan;
  if (appliquer) {
    await enTransaction(conn, async () => {
      plan = await planifier(conn, opts);
      for (const p of plan.propositions) {
        const [r] = await conn.query(
          `INSERT IGNORE INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, indice, statut)
           VALUES ('enonces', ?, ?, 'Taxon', ?, ?, ?, ?, ?, 'Candidate')`,
          [p.enonce, p.champ, p.espece, p.cle, p.libelle.slice(0, 500), METHODE, `matière ${p.matiere} ; espèce ${p.espece} (binôme ${p.comment === "exact" ? "exact" : "contenu dans le texte"})`]
        );
        if (r.affectedRows !== 1) throw new Error(`énoncé ${p.enonce}, ${p.champ} : proposition déjà écrite entre-temps ; arrêt, rien n'est écrit.`);
        ecrites++;
      }
    });
  } else {
    plan = await planifier(conn, opts);
  }
  return { appliquer, ...plan, aEcrire: plan.propositions.length, ecrites };
}

export function decrire(r) {
  const L = [r.appliquer ? "Mode --appliquer : une transaction ; aucune ligne n'est modifiée ni retirée." : "Mode --liste : rien n'est écrit (--appliquer pour écrire).", ""];
  L.push(`Ponts acceptés vers une matière : ${nb(r.ponts)}.`);
  const exacts = r.propositions.filter(p => p.comment === "exact").length;
  L.push(`Propositions « ${METHODE} » : ${nb(r.propositions.length)} (${nb(exacts)} binômes exacts, ${nb(r.propositions.length - exacts)} contenus).`);
  for (const p of r.propositions) L.push(`  énoncé ${p.enonce}, ${p.champ} : matière ${p.matiere} → espèce ${p.espece} (${p.binome}, ${p.comment})`);
  L.push(`Déjà présentes (rien n'est écrit) : ${nb(r.dejaPresentes.length)}.`);
  for (const p of r.dejaPresentes) L.push(`  énoncé ${p.enonce}, ${p.champ} : espèce ${p.espece}, ligne ${p.ligne} (${p.statut})`);
  L.push(`Laissés : ${nb(r.laisses.length)}.`);
  for (const p of r.laisses) L.push(`  énoncé ${p.enonce}, ${p.champ} : matière ${p.matiere} — ${p.motif}`);
  L.push("", "Le pont vers la matière reste accepté ; Ted décide dans /admin/sources/rapprochements, filtre « espèce de la matière ».", ligneFinale(r.aEcrire, r.ecrites));
  return L.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN5(process.argv.slice(2));
  if (o.erreur) {
    console.error(o.erreur);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer, entre: o.entre });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return 0;
  } finally {
    await conn.end();
  }
});
