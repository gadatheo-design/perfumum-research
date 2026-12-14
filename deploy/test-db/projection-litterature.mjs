/**
 * Liens de littérature de la base « à l'échelle » (lot L3, suite du 13.12).
 *
 * litterature_liens naît d'une migration du lot L3 : la copie de la vraie base
 * du 14.11 ne l'a pas, le relevé de Cowork (echelle-reelle.json) non plus, et
 * le chargeur laisse vide une table créée par une migration. Pour que le test
 * des 2 Mo pèse l'onglet « Littérature » (litterature.parEntite) sur une table
 * pleine, la base à l'échelle y sème un volume PROJETÉ, pas relevé :
 *
 *   30 liens par plante : 10 « rapporté dans » (méthode A, LOTUS, sur le
 *   couple plante–molécule), 10 B et 10 C « repérés automatiquement ».
 *
 * Tous au statut automatique, donc publics ; les liens B et C portent un
 * extrait long et une licence libre, le cas le plus lourd pour une page.
 * Lignes synthétiques seulement, aucune donnée réelle. Le profil relevé
 * (echelle-reelle.json) n'est pas touché.
 */

export const LIENS_PAR_PLANTE = 30;

export const ORIGINE =
  "Volume projeté, pas relevé : litterature_liens n'existe pas sur la copie du 14.11. " +
  "30 liens par plante (10 A, 10 B, 10 C), statut automatique, extraits longs et licence libre.";

/** Colonnes écrites, dans l'ordre des valeurs de liensDeLaPlante(). */
export const COLONNES = [
  "entite_type",
  "entite_id",
  "entite_id2",
  "bibliography_entry_id",
  "methode",
  "source",
  "relation",
  "extrait",
  "position",
  "autres_entites",
  "acces_ouvert",
  "licence",
  "plant_id",
  "molecule_id",
  "reference_wikidata",
  "statut",
  "detail",
  "lot_id",
];

const PHRASE =
  "Texte synthetique de remplissage pour la mesure du poids des reponses, sans aucune donnee reelle. ";
/** Un extrait de plusieurs phrases, 1 600 caractères environ : la page n'en garde qu'une. */
const EXTRAIT = PHRASE.repeat(16).trim();
const AUTRES = JSON.stringify(Array.from({ length: 8 }, (_, i) => ({ type: "molecule", nom: `molecule-synthetique-${i + 1}` })));

/**
 * Les 30 liens d'une plante, en tableaux de valeurs (ordre de COLONNES).
 * Fiche et molécule tournent sur toute la table : aucune clé unique en double.
 */
export function liensDeLaPlante(p, { molecules, fiches, lotId }) {
  const lignes = [];
  for (let k = 0; k < LIENS_PAR_PLANTE; k++) {
    const methode = k < 10 ? "A" : k < 20 ? "B" : "C";
    const fiche = (((p - 1) * LIENS_PAR_PLANTE + k) % fiches) + 1;
    if (methode === "A") {
      const molecule = (((p - 1) * 10 + k) % molecules) + 1;
      lignes.push([
        "couple", p, molecule, fiche, "A", "LOTUS", "rapporte la présence",
        null, null, null, null, null,
        p, molecule, `Q${900000 + p * 10 + k}`, "automatique",
        "base à l'échelle : lien synthétique", lotId,
      ]);
    } else {
      lignes.push([
        "plante", p, 0, fiche, methode, methode === "B" ? "OpenAlex" : "Europe PMC", "mentionne",
        EXTRAIT, methode === "B" ? "résumé" : "passage annoté", AUTRES, 1, "cc-by",
        null, null, null, "automatique",
        "base à l'échelle : lien synthétique", lotId,
      ]);
    }
  }
  return lignes;
}

/** Sème les liens de toutes les plantes. Rend le nombre de lignes écrites. */
export async function semerLitterature(conn, { plantes, molecules, fiches }) {
  const [lot] = await conn.query(
    "INSERT INTO litterature_lots (nature, etat, note) VALUES ('echelle', 'fini', ?)",
    [ORIGINE]
  );
  const lotId = lot.insertId;
  const noms = COLONNES.map(c => "`" + c + "`").join(", ");
  let ecrites = 0;
  let paquet = [];
  const envoyer = async () => {
    if (!paquet.length) return;
    const [resultat] = await conn.query(`INSERT INTO litterature_liens (${noms}) VALUES ?`, [paquet]);
    ecrites += resultat.affectedRows;
    paquet = [];
  };
  for (let p = 1; p <= plantes; p++) {
    paquet.push(...liensDeLaPlante(p, { molecules, fiches, lotId }));
    if (paquet.length >= 1500) await envoyer();
  }
  await envoyer();
  return ecrites;
}
