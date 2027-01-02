#!/usr/bin/env node
/**
 * Lot N5a, partie D : des préparations (raw_materials) rattachées à une autre plante que la leur.
 * Décisions dans deploy/nettoyage/n5/n5-preparations.tsv (preparation, plante_actuelle,
 * plante_proposee, raison), relues une à une : 17 changent de fiche, 4 sont détachées (plante
 * proposée vide : plant_id passe à NULL).
 *
 * Une ligne est refusée, et nommée, si plant_id n'est plus la plante actuelle, ou si la plante
 * proposée n'existe pas ou est masquée (plantes_masquees). Une ligne qui porte déjà la plante
 * proposée est « déjà faite ». Archive d'abord (origine « nettoyage-N5a »), une transaction.
 *
 * Usage (Shell de Render) :
 *   node deploy/nettoyage/n5-preparations.mjs [--liste | --appliquer] [--json]
 * Code 3 si une ligne est refusée.
 */
import { enTransaction, lancer, lireStructure, nb, ouvrir } from "./commun.mjs";
import { archiverParId, ligneFinale, lireAnnexe, lireOptionsN5, vide } from "./n5-commun.mjs";

export const lireDecisions = () => lireAnnexe("n5-preparations.tsv");

const entier = v => (vide(v) ? null : Number(v));

async function planifier(conn, decisions, { verrou, masquees }) {
  const lignes = [];
  for (const d of decisions) {
    const preparation = Number(d.preparation);
    const actuelle = entier(d.plante_actuelle);
    const proposee = entier(d.plante_proposee);
    const l = { preparation, actuelle, proposee, raison: d.raison ?? "", etat: "a-faire", motif: null };
    lignes.push(l);
    const refus = motif => Object.assign(l, { etat: "refusee", motif });
    const [[p]] = await conn.query(`SELECT id, plant_id FROM raw_materials WHERE id = ?${verrou ? " FOR UPDATE" : ""}`, [preparation]);
    if (!p) {
      refus("préparation absente de raw_materials");
      continue;
    }
    const plante = p.plant_id === null ? null : Number(p.plant_id);
    if (plante === proposee) {
      l.etat = "deja-faite";
      continue;
    }
    if (plante !== actuelle) {
      refus(`plant_id est ${plante ?? "vide"}, attendu ${actuelle ?? "vide"} (la plante actuelle de l'annexe)`);
      continue;
    }
    if (proposee !== null) {
      const [[existe]] = await conn.query("SELECT id FROM plants WHERE id = ?", [proposee]);
      if (!existe) {
        refus(`la plante proposée ${proposee} n'existe pas`);
        continue;
      }
      if (masquees) {
        const [[m]] = await conn.query("SELECT plant_id FROM plantes_masquees WHERE plant_id = ?", [proposee]);
        if (m) refus(`la plante proposée ${proposee} est masquée (plantes_masquees)`);
      }
    }
  }
  return lignes;
}

/** `decisions` remplace l'annexe (tests). */
export async function executer(conn, { appliquer = false, decisions = null } = {}) {
  const lues = decisions ?? lireDecisions();
  const structure = await lireStructure(conn);
  const masquees = structure.has("plantes_masquees");
  const sortie = { appliquer, lignes: [], aEcrire: 0, ecrites: 0, refusees: 0 };
  const travail = async verrou => {
    sortie.lignes = await planifier(conn, lues, { verrou, masquees });
    const aFaire = sortie.lignes.filter(l => l.etat === "a-faire");
    sortie.aEcrire = aFaire.length;
    sortie.refusees = sortie.lignes.filter(l => l.etat === "refusee").length;
    if (!verrou || !aFaire.length) return;
    const parId = new Map(aFaire.map(l => [l.preparation, l]));
    await archiverParId(conn, {
      table: "raw_materials",
      colonnes: structure.get("raw_materials"),
      ids: aFaire.map(l => l.preparation),
      raison: id => {
        const l = parId.get(Number(id));
        return `N5a : préparation ${l.proposee === null ? "détachée" : `rattachée à ${l.proposee}`} au lieu de ${l.actuelle} — ${l.raison}`;
      },
    });
    for (const l of aFaire) {
      const [r] = await conn.query("UPDATE raw_materials SET plant_id = ? WHERE id = ? AND plant_id <=> ?", [l.proposee, l.preparation, l.actuelle]);
      if (r.affectedRows !== 1) throw new Error(`raw_materials ${l.preparation} : la ligne a changé pendant l'écriture ; arrêt, rien n'est écrit.`);
      l.etat = "faite";
      sortie.ecrites++;
    }
  };
  if (appliquer) await enTransaction(conn, () => travail(true));
  else await travail(false);
  return sortie;
}

const ETAT = { "a-faire": "à faire", faite: "faite", "deja-faite": "déjà faite", refusee: "REFUSÉE" };

export function decrire(r) {
  const L = [r.appliquer ? "Mode --appliquer : une transaction, archive d'abord (origine nettoyage-N5a)." : "Mode --liste : rien n'est écrit (--appliquer pour écrire).", ""];
  for (const l of r.lignes) {
    const vers = l.proposee === null ? "détachée (plant_id vide)" : `→ ${l.proposee}`;
    L.push(`raw_materials ${l.preparation} : ${l.actuelle ?? "vide"} ${vers} — ${ETAT[l.etat]}${l.motif ? ` : ${l.motif}` : ""}`);
  }
  const compte = e => r.lignes.filter(l => l.etat === e).length;
  L.push(
    "",
    `Total : ${nb(r.lignes.length)} préparations — ${nb(compte("faite"))} faites, ${nb(compte("a-faire"))} à faire, ${nb(compte("deja-faite"))} déjà faites, ${nb(compte("refusee"))} refusées.`,
    ligneFinale(r.aEcrire, r.ecrites)
  );
  return L.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN5(process.argv.slice(2));
  if (o.erreur || o.entre) {
    console.error(o.erreur ?? "--entre n'a pas de sens ici : les préparations sont celles de l'annexe.");
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return r.refusees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
