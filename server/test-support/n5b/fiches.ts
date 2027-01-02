/**
 * Lot N5b-1 : les fiches inventées que lisent les tests de deploy/nettoyage/n5b-pubchem-lecture.mjs,
 * et que tools/enregistrer-reponses-n5b.ts fait lire au vrai PubChem pour refaire
 * server/test-support/n5b/reponses.json. Des composés publics, aucune donnée de la base.
 *
 * `decalage` : la fiche de test porte l'identifiant ID + decalage (ID choisi par chaque test).
 */
export type FicheIdentite = {
  decalage: number;
  name: string;
  name_en: string | null;
  chemicalFormula: string | null;
  formula: string | null;
  pubchem_cid: number | null;
  cas_number: string | null;
  inchi_key: string | null;
  motif: string;
  avis: "conforme" | "formule" | "identifiant" | "à regarder";
  /** Un fragment de la raison attendue. */
  raison: RegExp;
};

export const FICHES_IDENTITES: FicheIdentite[] = [
  {
    decalage: 1,
    name: "Aldéhyde C-12 MNA",
    name_en: "Aldehyde C-12 MNA",
    chemicalFormula: "C12H24O",
    formula: null,
    pubchem_cid: 61031,
    cas_number: "110-41-8",
    inchi_key: "NFAVNWJJYQAGNB-UHFFFAOYSA-N",
    motif: "formule ou CID partagé",
    avis: "conforme",
    raison: /^$/,
  },
  {
    decalage: 2,
    name: "(E)-alpha-bisabolene",
    name_en: null,
    chemicalFormula: "C15H26",
    formula: "C₁₅H₂₄",
    pubchem_cid: 5315468,
    cas_number: "70286-32-7",
    inchi_key: "YHBUQBJHSRGZNF-VGOFMYFVSA-N",
    motif: "lot des 17-18 mars",
    avis: "formule",
    raison: /PubChem C15H24 ; chemicalFormula C15H26/,
  },
  {
    decalage: 3,
    name: "Méthylnonylacétaldéhyde",
    name_en: "Aldehyde C-12 MNA",
    chemicalFormula: "C₁₂H₂₄O",
    formula: null,
    pubchem_cid: 8194,
    cas_number: "110-41-8",
    inchi_key: "HFJRKMMYBMWEAD-UHFFFAOYSA-N",
    motif: "CAS en conflit",
    avis: "identifiant",
    raison: /le CAS rend le CID 61031 « 2-Methylundecanal »/,
  },
  {
    decalage: 4,
    name: "Epi-beta-santalene",
    name_en: null,
    chemicalFormula: "C15H24",
    formula: null,
    pubchem_cid: 24798703,
    cas_number: "26472-41-3",
    inchi_key: null,
    motif: "CAS en conflit ; nom en double",
    avis: "à regarder",
    raison: /le CAS rend le CID 442911 « Humulone », de formule C21H30O5, pas chemicalFormula \(C15H24\)/,
  },
  {
    decalage: 5,
    name: "Epi-beta-santalene",
    name_en: null,
    chemicalFormula: "C15H24",
    formula: null,
    pubchem_cid: 11106484,
    cas_number: null,
    inchi_key: "PGBNIHXXFQBCPU-QLFBSQMISA-N",
    motif: "nom en double",
    avis: "à regarder",
    raison: /sans numéro CAS/,
  },
  {
    decalage: 6,
    name: "(E)-alpha-bisabolene",
    name_en: null,
    chemicalFormula: "C15H24",
    formula: null,
    pubchem_cid: null,
    cas_number: "25532-79-0",
    inchi_key: null,
    motif: "formule ou CID partagé",
    avis: "identifiant",
    raison: /la fiche n'a pas d'identifiant PubChem ; le CAS rend le CID 24798703/,
  },
  {
    decalage: 7,
    name: "Humulone",
    name_en: "Aldehyde C-12 MNA",
    chemicalFormula: "C21H30O5",
    formula: null,
    pubchem_cid: 442911,
    cas_number: "0000-00-0",
    inchi_key: "VMSLCPKYRPDHLN-OAQYLSRUSA-N",
    motif: "CAS en conflit",
    avis: "à regarder",
    raison: /CAS inconnu de PubChem/,
  },
  {
    decalage: 8,
    name: "Dodécanal",
    name_en: "Aldehyde C-12 MNA",
    chemicalFormula: "C12H24O",
    formula: null,
    pubchem_cid: 999999999,
    cas_number: "112-54-9",
    inchi_key: "HFJRKMMYBMWEAD-UHFFFAOYSA-N",
    motif: "formule ou CID partagé",
    avis: "identifiant",
    raison: /l'identifiant de la fiche est inconnu de PubChem ; le CAS rend le CID 8194 « Dodecanal »/,
  },
];

export type FicheNomQid = {
  decalage: number;
  name: string;
  inchi_key: string | null;
  pubchem_cid: number | null;
  /** null : la fiche n'est pas de la famille (son nom n'est pas un identifiant Wikidata). */
  accord: string | null;
};

export const FICHES_NOMS_QID: FicheNomQid[] = [
  { decalage: 11, name: "Q105024332", inchi_key: "LHGVFZTZFXWLCP-UHFFFAOYSA-N", pubchem_cid: 460, accord: "même CID" },
  { decalage: 12, name: "Q4115189", inchi_key: "NZGWDASTMWDZIW-MRVPVSSYSA-N", pubchem_cid: null, accord: "fiche sans CID" },
  { decalage: 13, name: "Q1", inchi_key: "AAAAAAAAAAAAAA-UHFFFAOYSA-N", pubchem_cid: 460, accord: "InChIKey inconnue de PubChem" },
  { decalage: 14, name: "Q2", inchi_key: null, pubchem_cid: null, accord: "sans InChIKey" },
  { decalage: 15, name: "Q3", inchi_key: "HFJRKMMYBMWEAD-UHFFFAOYSA-N", pubchem_cid: 61031, accord: "autre CID" },
  { decalage: 16, name: "Q12a", inchi_key: "LHGVFZTZFXWLCP-UHFFFAOYSA-N", pubchem_cid: 460, accord: null },
  { decalage: 17, name: "q123", inchi_key: "LHGVFZTZFXWLCP-UHFFFAOYSA-N", pubchem_cid: 460, accord: null },
  { decalage: 18, name: " Q5", inchi_key: "LHGVFZTZFXWLCP-UHFFFAOYSA-N", pubchem_cid: 460, accord: null },
  { decalage: 19, name: "Guaiacol", inchi_key: "LHGVFZTZFXWLCP-UHFFFAOYSA-N", pubchem_cid: 460, accord: null },
];
