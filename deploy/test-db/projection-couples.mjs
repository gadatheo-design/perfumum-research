/**
 * Couples plante–molécule projetés pour la base « à l'échelle » (lot L3, 14.12).
 *
 * « Appliquer » de la méthode A en masse crée dans plant_molecules les couples
 * que LOTUS rapporte et que la base n'a pas. L'aperçu des 9 premières plantes
 * lues en production en donne 2 489 à créer pour 833 déjà présents : la table
 * peut être multipliée plusieurs fois. Le relevé du 14.11 (31 484 couples) ne
 * dit rien de ce volume, et le profil relevé (echelle-reelle.json) n'est pas
 * touché : ce module projette, à part, avec une variable.
 *
 *   TEST_DB_ECHELLE=reelle TEST_DB_COUPLES_FACTEUR=5 pnpm test:db:load
 *
 * porte plant_molecules à 5 fois le relevé (157 420 couples). Sans la
 * variable, rien ne change.
 *
 * Répartition, comme LOTUS le ferait :
 *   - les plantes : 80 % des couples nouveaux vont aux plantes qui n'en avaient
 *     pas au relevé (2 992 plantes sur 3 782 ; sur la base à l'échelle, les
 *     identifiants au-delà de 790), 20 % aux autres. Dans chaque groupe, une loi
 *     de Zipf (exposant 0,8) : quelques plantes très étudiées en reçoivent
 *     beaucoup, la plupart peu. Aucune ne dépasse 3 000 couples, la limite de
 *     lecture de LOTUS par plante (LIMITE_LOTUS_PAR_PLANTE) ;
 *   - les molécules : une loi de Zipf (exposant 1) sur leur rang, la molécule 1
 *     étant la plus fréquente. Les terpènes courants (limonène, myrcène,
 *     linalol) sont rapportés dans des centaines de plantes ; une molécule rare,
 *     dans une ou deux.
 * Tirage pseudo-aléatoire à graine fixe : même entrée, mêmes couples. Aucun
 * couple ne double un couple existant ni un autre couple projeté.
 *
 * Chaque couple est étiqueté comme ceux de la méthode A : source « LOTUS
 * (Wikidata) », une note, aucun pourcentage. Lignes synthétiques seulement.
 */

export const SOURCE_LOTUS = "LOTUS (Wikidata)";
/** Plantes qui avaient au moins un couple au relevé du 14.11 (790 sur 3 782). */
export const PLANTES_AVEC_COUPLES_AU_RELEVE = 790;
/** La limite de lecture de LOTUS par plante (server/litterature/lotusEnMasse.ts). */
export const MAX_COUPLES_PAR_PLANTE = 3000;
/** Part des couples nouveaux qui va aux plantes sans couple au relevé. */
export const PART_AUX_PLANTES_SANS_COUPLE = 0.8;
const EXPOSANT_PLANTES = 0.8;
const EXPOSANT_MOLECULES = 1;
/** Au-delà de ce nombre de couples pour une plante, tirage par clés (sans remise), plutôt que par rejet. */
const SEUIL_TIRAGE_PAR_CLES = 1000;

export const COLONNES_COUPLES = ["plant_id", "molecule_id", "source", "notes"];

/** Lit TEST_DB_COUPLES_FACTEUR : null sans effet (absente, vide, 1) ; un nombre de 1 à 20 ; refuse le reste. */
export function facteurDesCouples(valeur) {
  if (valeur === undefined || valeur === null || String(valeur).trim() === "") return null;
  const k = Number(valeur);
  if (!Number.isFinite(k) || k < 1 || k > 20) {
    throw new Error(`TEST_DB_COUPLES_FACTEUR=${valeur} : un nombre de 1 à 20 est attendu.`);
  }
  return k === 1 ? null : k;
}

/** Générateur pseudo-aléatoire à graine (mulberry32). */
function generateur(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Répartit `total` entre des places de poids donnés, sans dépasser leur plafond
 * (remplissage par niveaux), en entiers dont la somme fait `total`.
 */
function repartir(total, poids, plafonds) {
  const n = poids.length;
  const parts = new Array(n).fill(0);
  let reste = total;
  let libres = [...Array(n).keys()].filter(i => plafonds[i] > 0);
  while (reste > 1e-9 && libres.length) {
    const somme = libres.reduce((s, i) => s + poids[i], 0);
    const pleins = [];
    let distribue = 0;
    for (const i of libres) {
      const voulu = (reste * poids[i]) / somme;
      const place = plafonds[i] - parts[i];
      if (voulu >= place) {
        parts[i] += place;
        distribue += place;
        pleins.push(i);
      }
    }
    if (pleins.length === 0) {
      for (const i of libres) parts[i] += (reste * poids[i]) / somme;
      reste = 0;
      break;
    }
    reste -= distribue;
    const plein = new Set(pleins);
    libres = libres.filter(i => !plein.has(i));
  }
  // En entiers : parties entières, puis les plus grands restes.
  const entiers = parts.map(Math.floor);
  let manque = total - entiers.reduce((s, x) => s + x, 0);
  const ordre = [...Array(n).keys()].sort((a, b) => parts[b] - Math.floor(parts[b]) - (parts[a] - Math.floor(parts[a])) || a - b);
  for (const i of ordre) {
    if (manque <= 0) break;
    if (entiers[i] < plafonds[i]) {
      entiers[i]++;
      manque--;
    }
  }
  if (manque > 0) throw new Error(`Projection des couples : ${manque} couple(s) sans place.`);
  return entiers;
}

/**
 * Les couples nouveaux, [plante, molécule], pour porter plant_molecules à `facteur`
 * fois `couplesReleves`. `existants` : Map plante → Set des molécules déjà reliées.
 */
export function couplesProjetes({ facteur, couplesReleves, plantes, molecules, existants }) {
  const total = Math.round((facteur - 1) * couplesReleves);
  if (total <= 0) return [];
  const deja = p => existants.get(p)?.size ?? 0;
  const plafond = p => Math.max(0, Math.min(MAX_COUPLES_PAR_PLANTE, molecules) - deja(p));

  // Plantes : deux groupes, Zipf dans chacun.
  const groupes = [
    { ids: [], part: PART_AUX_PLANTES_SANS_COUPLE },
    { ids: [], part: 1 - PART_AUX_PLANTES_SANS_COUPLE },
  ];
  for (let p = 1; p <= plantes; p++) groupes[p > PLANTES_AVEC_COUPLES_AU_RELEVE ? 0 : 1].ids.push(p);
  const quotas = new Map();
  let reporte = 0;
  for (const [g, groupe] of groupes.entries()) {
    const voulu = g === 0 ? Math.round(total * groupe.part) : total - [...quotas.values()].reduce((s, x) => s + x, 0);
    const capacite = groupe.ids.reduce((s, p) => s + plafond(p), 0);
    const pris = Math.min(voulu + reporte, capacite);
    reporte = voulu + reporte - pris;
    const parts = repartir(
      pris,
      groupe.ids.map((_, rang) => 1 / Math.pow(rang + 1, EXPOSANT_PLANTES)),
      groupe.ids.map(plafond)
    );
    groupe.ids.forEach((p, i) => parts[i] && quotas.set(p, parts[i]));
  }
  if (reporte > 0) throw new Error(`Projection des couples : ${reporte} couple(s) sans place.`);

  // Molécules : Zipf sur le rang (molécule 1 la plus fréquente).
  const poidsMolecule = m => 1 / Math.pow(m, EXPOSANT_MOLECULES);
  const cumul = new Float64Array(molecules);
  let s = 0;
  for (let m = 1; m <= molecules; m++) cumul[m - 1] = s += poidsMolecule(m);
  const tirer = u => {
    const cible = u * s;
    let bas = 0;
    let haut = molecules - 1;
    while (bas < haut) {
      const milieu = (bas + haut) >> 1;
      if (cumul[milieu] < cible) bas = milieu + 1;
      else haut = milieu;
    }
    return bas + 1;
  };

  const couples = [];
  for (const [p, q] of quotas) {
    const hasard = generateur(0x5eed ^ Math.imul(p, 2654435761));
    const pris = new Set(existants.get(p) ?? []);
    const choisies = [];
    if (q > SEUIL_TIRAGE_PAR_CLES) {
      // Tirage pondéré sans remise : clé u^(1/poids), les q plus grandes.
      const cles = [];
      for (let m = 1; m <= molecules; m++) if (!pris.has(m)) cles.push([Math.pow(hasard(), 1 / poidsMolecule(m)), m]);
      cles.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
      for (let i = 0; i < q; i++) choisies.push(cles[i][1]);
    } else {
      while (choisies.length < q) {
        const m = tirer(hasard());
        if (pris.has(m)) continue;
        pris.add(m);
        choisies.push(m);
      }
    }
    for (const m of choisies) couples.push([p, m]);
  }
  return couples;
}

/** Les valeurs d'une ligne de plant_molecules (ordre de COLONNES_COUPLES). */
export function ligneDeCouple(plante, molecule) {
  return [
    plante,
    molecule,
    SOURCE_LOTUS,
    `Base à l'échelle : couple synthétique projeté (lot L3), comme ceux que crée la méthode A : LOTUS par Wikidata, Q${100000 + molecule} trouvé dans Q${200000 + plante}.`,
  ];
}

/** Sème les couples projetés. Rend le nombre de lignes écrites. */
export async function semerCouples(conn, { facteur, couplesReleves, plantes, molecules }) {
  const [lignes] = await conn.query("SELECT plant_id, molecule_id FROM plant_molecules");
  const existants = new Map();
  for (const { plant_id, molecule_id } of lignes) {
    if (!existants.has(plant_id)) existants.set(plant_id, new Set());
    existants.get(plant_id).add(molecule_id);
  }
  const couples = couplesProjetes({ facteur, couplesReleves, plantes, molecules, existants });
  const noms = COLONNES_COUPLES.map(c => "`" + c + "`").join(", ");
  let ecrites = 0;
  for (let i = 0; i < couples.length; i += 2000) {
    const paquet = couples.slice(i, i + 2000).map(([p, m]) => ligneDeCouple(p, m));
    const [resultat] = await conn.query(`INSERT INTO plant_molecules (${noms}) VALUES ?`, [paquet]);
    ecrites += resultat.affectedRows;
  }
  return ecrites;
}
