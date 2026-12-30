#!/usr/bin/env node
/**
 * Lot N3d, C9 : les valeurs par défaut. Décision (a) de Ted : vider, avec archive.
 *
 *   node deploy/nettoyage/n3-defauts.mjs [--liste|--appliquer] [--json] [--entre=MIN-MAX]
 *
 * Sur la copie du 14.12 : 7 115 points d'ébullition sur 7 472 entre 180 et 219 °C ; 7 245
 * molécules à 50 sur les six axes du radar ; 7 201 molécules « validées » sans validated_by ; 460
 * recettes sur 492 avec les durées 15 / 45 / 120 min ; 3 517 plantes au statut IUCN « NE » ; 475
 * plantes « valide » sans validated_by. Ces valeurs sont des défauts (colonnes à défaut, ou valeurs
 * calculées), pas des mesures : on les vide, et les vraies reviendront plus tard, avec leur source.
 *
 * --liste (par défaut) est la mesure : ce que Ted lit pour confirmer avant d'écrire.
 *   - molecules.boilingPoint : la distribution exacte (valeurs les plus fréquentes), puis chaque
 *     valeur classée. Les points d'ébullition générés viennent du bouton « Enrichir » de /admin
 *     (`estimatePropertiesFromProfile`, retiré au lot D2a) : une valeur du dictionnaire,
 *     cherchée par une partie du nom, sinon une base tirée du profil olfactif (200 sans mot-clé)
 *     plus un écart de −20 à +19 tiré du nom. Classes :
 *       « générée » : la valeur que rend ce calcul pour le nom et le profil d'aujourd'hui, ou pour
 *         un profil sans mot-clé (base 200) → vidée ;
 *       « générée (dictionnaire) » : la valeur du dictionnaire d'une autre molécule, trouvée par
 *         une partie du nom (« pyrazine » pour toute pyrazine) → vidée ;
 *       « dictionnaire, nom exact » : la molécule porte le nom de l'entrée du dictionnaire → gardée ;
 *       « à examiner » : la valeur d'une autre base de profil (le profil a changé depuis ?) →
 *         gardée, dix exemples donnés ;
 *       « gardée » : aucune de ces valeurs (une valeur isolée entre 180 et 219 peut être vraie).
 *   - le radar : les six axes à 50 exactement → les six vidés (un axe à 50 parmi d'autres reste) ;
 *   - « validé » sans validated_by : molecules.status 'validated' → 'draft', molecules.validation_status
 *     'valide' → 'brouillon' (c'est elle que les pages lisent), plants.validation_status 'valide' →
 *     'brouillon', plants.status 'validated' → 'draft' ;
 *   - recettes : le triplet exact 15 / 45 / 120 → les trois durées vidées (un autre triplet reste) ;
 *   - plants.conservation_status 'NE' → vidé (« non évalué » n'est pas une évaluation).
 *
 * --appliquer : une fiche à la fois, dans une transaction : la ligne entière copiée dans
 * archive_valeurs (origine « nettoyage-N3 », une ligne d'archive par fiche, avec toutes les valeurs
 * d'avant), puis un UPDATE conditionné aux valeurs lues (une valeur changée entre-temps arrête le
 * script, rien d'écrit pour cette fiche). Relancé, il ne trouve plus rien.
 *
 * --entre=MIN-MAX borne les identifiants lus (essai sur une partie, tests).
 *
 * Le bouton « Enrichir » de /admin, qui regénérait ces points d'ébullition, est retiré (lot D2a).
 * Les volatilités, intensités et masses qu'il a écrites : d2-valeurs-calculees.mjs.
 */
import { lancer, ouvrir } from "./commun.mjs";
import { lireOptionsN2 } from "./n2-commun.mjs";
import { ORIGINE_N3, colonnesDe, ecrireChamps } from "./n3b-commun.mjs";

/**
 * Le dictionnaire de `estimatePropertiesFromProfile` (server/db/scientific-data.ts, retirée au lot
 * D2a), dans le même ordre (la première clé trouvée l'emporte) : une partie du nom, le point
 * d'ébullition, la masse molaire, la famille. Copie vérifiée par server/n3-defauts-estimation.test.ts
 * contre une table relevée sur ce code avant son retrait.
 */
export const DICTIONNAIRE = [
  ["limonène", 176, 136, "Monoterpène"],
  ["limonene", 176, 136, "Monoterpène"],
  ["α-pinène", 155, 136, "Monoterpène"],
  ["pinène", 155, 136, "Monoterpène"],
  ["β-pinène", 166, 136, "Monoterpène"],
  ["myrcène", 167, 136, "Monoterpène"],
  ["linalol", 198, 154, "Monoterpénol"],
  ["linalool", 198, 154, "Monoterpénol"],
  ["géraniol", 230, 154, "Monoterpénol"],
  ["terpinéol", 219, 154, "Monoterpénol"],
  ["menthol", 212, 156, "Monoterpénol"],
  ["eucalyptol", 176, 154, "Oxyde terpénique"],
  ["camphre", 204, 152, "Cétone terpénique"],
  ["caryophyllène", 262, 204, "Sesquiterpène"],
  ["β-caryophyllène", 262, 204, "Sesquiterpène"],
  ["humulène", 166, 204, "Sesquiterpène"],
  ["bisabolol", 153, 222, "Sesquiterpénol"],
  ["farnesol", 283, 222, "Sesquiterpénol"],
  ["vétiver", 290, 218, "Sesquiterpène"],
  ["patchouli", 287, 222, "Sesquiterpénol"],
  ["citral", 229, 152, "Aldéhyde terpénique"],
  ["vanilline", 285, 152, "Aldéhyde aromatique"],
  ["cinnamaldéhyde", 248, 132, "Aldéhyde aromatique"],
  ["eugénol", 254, 164, "Phénol"],
  ["thymol", 232, 150, "Phénol"],
  ["coumarine", 301, 146, "Lactone"],
  ["géosmine", 270, 182, "Alcool bicyclique"],
  ["ambroxan", 320, 236, "Ambre synthétique"],
  ["indole", 254, 117, "Hétérocycle azoté"],
  ["skatole", 265, 131, "Hétérocycle azoté"],
  ["acide hexanoïque", 205, 116, "Acide gras"],
  ["acide butyrique", 164, 88, "Acide gras"],
  ["pyrazine", 115, 80, "Pyrazine"],
  ["furfural", 162, 96, "Furane"],
];

/** Les bases tirées du profil olfactif (point d'ébullition, masse, famille), dans l'ordre des tests de la fonction ; 200, 150 et « Non classé » sans mot-clé. */
const PROFILS = [
  [["citron", "agrume"], 176, 136, "Monoterpène"],
  [["bois", "cèdre"], 260, 204, "Sesquiterpène"],
  [["floral", "rose"], 220, 154, "Monoterpénol"],
  [["vanille", "sucré"], 250, 152, "Aldéhyde"],
  [["épic", "clou"], 245, 164, "Phénol"],
  [["terre", "mousse"], 270, 182, "Alcool bicyclique"],
  [["musc", "ambre"], 310, 250, "Musc synthétique"],
  [["menthe", "frais"], 212, 156, "Monoterpénol"],
];
export const BASES_PROFIL = [200, ...PROFILS.map(([, b]) => b)];

/** L'écart tiré du nom : somme des codes de caractères, modulo 40, moins 20 (de −20 à +19). */
export const variationDuNom = nom => (sommeDuNom(nom) % 40) - 20;

/** La somme des codes de caractères du nom, comme `name.split('')` : unité UTF-16 par unité. */
export function sommeDuNom(nom) {
  const s = String(nom ?? "");
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash += s.charCodeAt(i);
  return hash;
}

/** Ce que `estimatePropertiesFromProfile` rendait pour ce nom et ce profil : `valeur` est le point d'ébullition. */
export function estimerPointEbullition(nom, profil) {
  const n = String(nom ?? "").toLowerCase();
  for (const [cle, valeur, masse, famille] of DICTIONNAIRE) {
    if (n.includes(cle) || cle.includes(n)) return { voie: "dictionnaire", cle, valeur, masse, famille };
  }
  const p = String(profil ?? "").toLowerCase();
  const [, base, masse, famille] = PROFILS.find(([mots]) => mots.some(m => p.includes(m))) ?? [[], 200, 150, "Non classé"];
  return { voie: "profil", base, valeur: base + variationDuNom(nom), masse: masse + (sommeDuNom(nom) % 30) - 15, famille };
}

export const CLASSES = ["générée", "générée (dictionnaire)", "à examiner", "dictionnaire, nom exact", "gardée"];
const VIDEES = new Set(["générée", "générée (dictionnaire)"]);

/** La classe d'un point d'ébullition (voir l'en-tête). */
export function classerPointEbullition(nom, profil, valeur) {
  const v = Number(valeur);
  const e = estimerPointEbullition(nom, profil);
  if (e.voie === "dictionnaire") {
    if (v !== e.valeur) return "gardée";
    return String(nom ?? "").toLowerCase() === e.cle ? "dictionnaire, nom exact" : "générée (dictionnaire)";
  }
  const ecart = variationDuNom(String(nom ?? ""));
  if (v === e.valeur || v === 200 + ecart) return "générée";
  if (BASES_PROFIL.some(b => b + ecart === v)) return "à examiner";
  return "gardée";
}

const RADAR = ["radar_intensity", "radar_freshness", "radar_warmth", "radar_sweetness", "radar_spiciness", "radar_earthiness"];
const DUREES = ["duree_tete_min", "duree_coeur_min", "duree_fond_min"];
const DUREES_DEFAUT = [15, 45, 120];
const sansValideur = l => l.validated_by === null || l.validated_by === undefined;

/** « --entre=MIN-MAX » → [min, max]. */
export function lireEntre(texte) {
  const m = /^(\d+)-(\d+)$/.exec(String(texte ?? "").trim());
  if (!m || Number(m[1]) > Number(m[2])) throw new Error(`--entre=${texte} illisible : MIN-MAX, deux identifiants`);
  return [Number(m[1]), Number(m[2])];
}

const parValeur = (liste, f) => {
  const c = {};
  for (const l of liste) {
    const k = f(l) ?? "(vide)";
    c[k] = (c[k] ?? 0) + 1;
  }
  return c;
};
const plusFrequentes = (compte, n) =>
  Object.entries(compte)
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .slice(0, n);

async function lire(conn, table, colonnes, entre) {
  const existantes = new Set(await colonnesDe(conn, table));
  const lues = colonnes.filter(c => existantes.has(c));
  const [lignes] = await conn.query(
    `SELECT ${lues.map(c => `\`${c}\``).join(", ")} FROM \`${table}\`${entre ? " WHERE id BETWEEN ? AND ?" : ""} ORDER BY id`,
    entre ?? []
  );
  return { lignes, absentes: colonnes.filter(c => !existantes.has(c)) };
}

/** Écrit (ou compte) les fiches d'une table : `regle(l)` → { apres, motifs } ou null. */
async function ecrire(conn, table, lignes, regle, appliquer) {
  const r = { aEcrire: 0, ecrites: 0 };
  for (const l of lignes) {
    const changement = regle(l);
    if (!changement) continue;
    r.aEcrire++;
    if (!appliquer) continue;
    const avant = Object.fromEntries(Object.keys(changement.apres).map(c => [c, l[c] ?? null]));
    await ecrireChamps(conn, table, l.id, avant, changement.apres, `N3d, C9 : valeurs par défaut vidées (${changement.motifs.join(", ")})`);
    r.ecrites++;
    if (r.ecrites % 500 === 0) process.stderr.write(`${table} : ${r.ecrites} fiches écrites…\n`);
  }
  return r;
}

export async function executer({ appliquer = false, entre = null, conn: donnee = null } = {}) {
  const conn = donnee ?? (await ouvrir());
  try {
    const m = await lire(conn, "molecules", ["id", "name", "olfactiveProfile", "boilingPoint", ...RADAR, "status", "validation_status", "validated_by"], entre);
    const r = await lire(conn, "recettes", ["id", ...DUREES], entre);
    const p = await lire(conn, "plants", ["id", "conservation_status", "validation_status", "status", "validated_by"], entre);

    // Mesure.
    const avecPoint = m.lignes.filter(l => l.boilingPoint !== null && l.boilingPoint !== undefined);
    for (const l of avecPoint) l.classe = classerPointEbullition(l.name, l.olfactiveProfile, l.boilingPoint);
    const dans180 = avecPoint.filter(l => l.boilingPoint >= 180 && l.boilingPoint <= 219);
    const exemple = l => ({ id: Number(l.id), nom: l.name, valeur: l.boilingPoint, profil: l.olfactiveProfile ?? null });
    const radarTous = (l, v) => RADAR.every(c => (v === null ? l[c] === null || l[c] === undefined : Number(l[c]) === v));
    const triplets = plusFrequentes(parValeur(r.lignes, l => DUREES.map(c => l[c] ?? "—").join(" / ")), 10).map(([t, n]) => {
      const [tete, coeur, fond] = t.split(" / ");
      return { tete, coeur, fond, n };
    });
    const estDefaut = l => DUREES.every((c, i) => l[c] !== null && Number(l[c]) === DUREES_DEFAUT[i]);

    const mesure = {
      molecules: {
        total: m.lignes.length,
        pointEbullition: {
          renseignes: avecPoint.length,
          entre180et219: dans180.length,
          frequentes: plusFrequentes(parValeur(avecPoint, l => l.boilingPoint), 15).map(([valeur, n]) => ({ valeur: Number(valeur), n })),
          classes: Object.fromEntries(CLASSES.map(c => [c, avecPoint.filter(l => l.classe === c).length])),
          classesEntre180et219: Object.fromEntries(CLASSES.map(c => [c, dans180.filter(l => l.classe === c).length])),
          exemples: {
            "à examiner": avecPoint.filter(l => l.classe === "à examiner").slice(0, 10).map(exemple),
            "gardée entre 180 et 219": dans180.filter(l => l.classe === "gardée").slice(0, 10).map(exemple),
            "générée": avecPoint.filter(l => VIDEES.has(l.classe)).slice(0, 10).map(exemple),
          },
        },
        radar: {
          tous50: m.lignes.filter(l => radarTous(l, 50)).length,
          tousVides: m.lignes.filter(l => radarTous(l, null)).length,
          certains50: m.lignes.filter(l => !radarTous(l, 50) && RADAR.some(c => Number(l[c]) === 50 && l[c] !== null)).length,
        },
        status: m.absentes.includes("status") ? null : parValeur(m.lignes, l => l.status),
        statusValideSansValideur: m.lignes.filter(l => l.status === "validated" && sansValideur(l)).length,
        validationStatus: parValeur(m.lignes, l => l.validation_status),
        validationValideSansValideur: m.lignes.filter(l => l.validation_status === "valide" && sansValideur(l)).length,
      },
      recettes: { total: r.lignes.length, triplets, defaut: r.lignes.filter(estDefaut).length },
      plantes: {
        total: p.lignes.length,
        conservation: parValeur(p.lignes, l => l.conservation_status),
        validationStatus: parValeur(p.lignes, l => l.validation_status),
        validationValideSansValideur: p.lignes.filter(l => l.validation_status === "valide" && sansValideur(l)).length,
        status: p.absentes.includes("status") ? null : parValeur(p.lignes, l => l.status),
        statusValideSansValideur: p.lignes.filter(l => l.status === "validated" && sansValideur(l)).length,
      },
      colonnesAbsentes: { molecules: m.absentes, recettes: r.absentes, plants: p.absentes },
    };

    // Règles.
    const regles = { pointEbullition: 0, radar: 0, statutMolecule: 0, validationMolecule: 0, durees: 0, conservation: 0, validationPlante: 0, statutPlante: 0 };
    const regleMolecule = l => {
      const apres = {};
      const motifs = [];
      if (VIDEES.has(l.classe)) {
        apres.boilingPoint = null;
        motifs.push(`point d'ébullition ${l.classe}`);
        regles.pointEbullition++;
      }
      if (radarTous(l, 50)) {
        for (const c of RADAR) apres[c] = null;
        motifs.push("radar 50 × 6");
        regles.radar++;
      }
      if (l.status === "validated" && sansValideur(l)) {
        apres.status = "draft";
        motifs.push("status validated sans valideur");
        regles.statutMolecule++;
      }
      if (l.validation_status === "valide" && sansValideur(l)) {
        apres.validation_status = "brouillon";
        motifs.push("validation_status valide sans valideur");
        regles.validationMolecule++;
      }
      return motifs.length ? { apres, motifs } : null;
    };
    const regleRecette = l => {
      if (!estDefaut(l)) return null;
      regles.durees++;
      return { apres: Object.fromEntries(DUREES.map(c => [c, null])), motifs: ["durées 15 / 45 / 120"] };
    };
    const reglePlante = l => {
      const apres = {};
      const motifs = [];
      if (l.conservation_status === "NE") {
        apres.conservation_status = null;
        motifs.push("IUCN NE");
        regles.conservation++;
      }
      if (l.validation_status === "valide" && sansValideur(l)) {
        apres.validation_status = "brouillon";
        motifs.push("validation_status valide sans valideur");
        regles.validationPlante++;
      }
      if (l.status === "validated" && sansValideur(l)) {
        apres.status = "draft";
        motifs.push("status validated sans valideur");
        regles.statutPlante++;
      }
      return motifs.length ? { apres, motifs } : null;
    };

    const fiches = {
      molecules: await ecrire(conn, "molecules", m.lignes, regleMolecule, appliquer),
      recettes: await ecrire(conn, "recettes", r.lignes, regleRecette, appliquer),
      plantes: await ecrire(conn, "plants", p.lignes, reglePlante, appliquer),
    };
    return { entre, mesure, regles, fiches, ecrit: appliquer };
  } finally {
    if (!donnee) await conn.end();
  }
}

export function decrire(r) {
  const me = r.mesure;
  const pe = me.molecules.pointEbullition;
  const out = [
    `=== Valeurs par défaut (lot N3d, C9)${r.entre ? `, identifiants ${r.entre[0]} à ${r.entre[1]}` : ""} ===`,
    "",
    `Molécules : ${me.molecules.total}. Point d'ébullition renseigné : ${pe.renseignes}, dont ${pe.entre180et219} entre 180 et 219 °C.`,
    "Valeurs les plus fréquentes (valeur °C : molécules) :",
    "  " + pe.frequentes.map(f => `${f.valeur} : ${f.n}`).join(" ; "),
    "Classes (toutes / entre 180 et 219) :",
    ...CLASSES.map(c => `  ${c}\t${pe.classes[c]}\t${pe.classesEntre180et219[c]}${VIDEES.has(c) ? "\t→ vidée" : "\t→ gardée"}`),
  ];
  for (const [titre, liste] of Object.entries(pe.exemples)) {
    if (!liste.length) continue;
    out.push(`Exemples, ${titre} :`);
    for (const e of liste) out.push(`  ${e.id}\t${e.valeur} °C\t${e.nom}\t(profil : ${e.profil ?? "—"})`);
  }
  const rd = me.molecules.radar;
  out.push(
    `Radar : ${rd.tous50} molécules à 50 sur les six axes (→ vidés), ${rd.tousVides} déjà vides, ${rd.certains50} avec un axe ou plus à 50 parmi d'autres valeurs (gardés).`,
    `molecules.status : ${me.molecules.status ? Object.entries(me.molecules.status).map(([k, n]) => `${k} ${n}`).join(", ") : "colonne absente"} ; « validated » sans validated_by : ${me.molecules.statusValideSansValideur} (→ draft).`,
    `molecules.validation_status : ${Object.entries(me.molecules.validationStatus).map(([k, n]) => `${k} ${n}`).join(", ")} ; « valide » sans validated_by : ${me.molecules.validationValideSansValideur} (→ brouillon).`,
    "",
    `Recettes : ${me.recettes.total}. Triplets de durées (tête / cœur / fond, min) les plus fréquents :`,
    ...me.recettes.triplets.map(t => `  ${t.tete} / ${t.coeur} / ${t.fond}\t${t.n}`),
    `  15 / 45 / 120 exactement : ${me.recettes.defaut} (→ vidées).`,
    "",
    `Plantes : ${me.plantes.total}. Statut IUCN : ${Object.entries(me.plantes.conservation).map(([k, n]) => `${k} ${n}`).join(", ")} (NE → vidé).`,
    `plants.validation_status : ${Object.entries(me.plantes.validationStatus).map(([k, n]) => `${k} ${n}`).join(", ")} ; « valide » sans validated_by : ${me.plantes.validationValideSansValideur} (→ brouillon).`,
    `plants.status : ${me.plantes.status ? Object.entries(me.plantes.status).map(([k, n]) => `${k} ${n}`).join(", ") : "colonne absente"} ; « validated » sans validated_by : ${me.plantes.statusValideSansValideur} (→ draft).`,
    "",
    "Règles appliquées (fiches touchées par règle) :",
    ...Object.entries(r.regles).map(([k, n]) => `  ${k}\t${n}`),
    `Fiches : molécules ${r.fiches.molecules.aEcrire} à écrire, ${r.fiches.molecules.ecrites} écrites ; recettes ${r.fiches.recettes.aEcrire}, ${r.fiches.recettes.ecrites} ; plantes ${r.fiches.plantes.aEcrire}, ${r.fiches.plantes.ecrites}.`,
    r.ecrit ? `Écrit : chaque fiche archivée d'abord, une ligne par fiche (archive_valeurs, origine « ${ORIGINE_N3} »).` : "Rien n'a été écrit."
  );
  const absentes = Object.entries(me.colonnesAbsentes).filter(([, c]) => c.length);
  if (absentes.length) out.push(`Colonnes absentes (règle sautée) : ${absentes.map(([t, c]) => `${t}.${c.join(`, ${t}.`)}`).join(" ; ")}.`);
  return out.join("\n");
}

lancer(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const e = argv.find(a => a.startsWith("--entre="));
  const o = lireOptionsN2(argv.filter(a => a !== e));
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const r = await executer({ appliquer: o.appliquer, entre: e ? lireEntre(e.slice("--entre=".length)) : null });
  console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
  return 0;
});
