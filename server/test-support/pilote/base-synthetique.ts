/**
 * Une petite base synthétique pour les tests du pilote (lot L, étape 2).
 *
 * Aucune donnée réelle : six entités du jeu d'essai du brief (noms et identifiants publics), et
 * autour d'elles ce qu'il faut pour que chaque méthode ait quelque chose à rapprocher. Le lecteur
 * répond aux instructions du pilote d'après le nom de la table lue ; il garde chaque instruction
 * reçue, pour vérifier qu'aucune n'écrit.
 */
import type { LecteurBase, Ligne } from "../../bibliographie/base";

export const PLANTES: Ligne[] = [
  { id: 150008, name: "Encens", latin_name: "Boswellia sacra", synonyms: ["Boswellia carteri", "Boswellia bhaw-dajiana"], wikidata_qid: "Q133964", ncbi_tax_id: "173701" },
  { id: 30013, name: "Santal blanc", latin_name: "Santalum album", synonyms: [], wikidata_qid: "Q210858", ncbi_tax_id: "35974" },
  { id: 270006, name: "Iris pâle", latin_name: "Iris pallida", synonyms: '["Iris odoratissima"]', wikidata_qid: "Q161347", ncbi_tax_id: "29817" },
  // Deux taxons où Wikidata dit que le linalol a été trouvé (réponse enregistrée).
  { id: 41, name: "Armoise annuelle", latin_name: "Artemisia annua", synonyms: [], wikidata_qid: "Q1308044", ncbi_tax_id: "35608" },
  { id: 42, name: "Achillée", latin_name: "Achillea abrotanoides", synonyms: null, wikidata_qid: "Q14946568", ncbi_tax_id: "" },
  // Un nom commun générique et un nom trop court : le dictionnaire les refuse.
  { id: 43, name: "Rose", latin_name: "Rosa damascena", synonyms: [], wikidata_qid: "Q1543461", ncbi_tax_id: "3765" },
  { id: 44, name: "Pin", latin_name: "Pinus sylvestris", synonyms: [], wikidata_qid: "Q133128", ncbi_tax_id: "3349" },
];

export const MOLECULES: Ligne[] = [
  {
    id: 30002,
    name: "Linalol",
    iupac_name: "3,7-dimethylocta-1,6-dien-3-ol",
    cas_number: "78-70-6",
    pubchem_synonyms: ["Linalool", "78-70-6", "(±)-Linalool", "UNII-D81QY6I88E", "CHEBI:17580", "NSC 3789", "beta-Linalool", "Linalyl alcohol"],
    wikidata_qid: "Q410932",
    inchi_key: "CDOSHBSSFJOMGT-UHFFFAOYSA-N",
    chebi_id: "CHEBI:17580",
  },
  // Rapprochée de Wikidata par son identifiant.
  { id: 51, name: "Limonène", iupac_name: "", cas_number: "138-86-3", pubchem_synonyms: ["Limonene", "(±)-limonene", "Dipentene"], wikidata_qid: "Q278809", inchi_key: "XMGQYMWWDOXHJM-UHFFFAOYSA-N", chebi_id: "15384" },
  // Sans identifiant Wikidata : rapprochée par son InChIKey (acide élémolique, réponse enregistrée).
  { id: 52, name: "Acide élémolique", iupac_name: "", cas_number: "", pubchem_synonyms: ["Elemolic acid"], wikidata_qid: null, inchi_key: "NBSBUIQBEPROBM-VGYIVZNUSA-N", chebi_id: "" },
  { id: 53, name: "α-Pinène", iupac_name: "", cas_number: "80-56-8", pubchem_synonyms: ["alpha-Pinene", "2-Pinene"], wikidata_qid: "Q2095629", inchi_key: "GRWFGVWFFZKLTI-UHFFFAOYSA-N", chebi_id: "36740" },
  { id: 54, name: "Eau", iupac_name: "oxidane", cas_number: "7732-18-5", pubchem_synonyms: ["Water", "H2O"], wikidata_qid: "Q283", inchi_key: "XLYOFNOQVPJJNP-UHFFFAOYSA-N", chebi_id: "15377" },
  { id: 55, name: "Acide boswellique", iupac_name: "", cas_number: "", pubchem_synonyms: "[\"Boswellic acid\", \"beta-Boswellic acid\"]", wikidata_qid: "", inchi_key: "", chebi_id: "" },
];

export const AXES: Ligne[] = [
  {
    id: 4,
    code: "AX4",
    axis_code: "AX4",
    name: "Résines et encens",
    description:
      "Frankincense and other aromatic resins: botany of Boswellia, chemistry of boswellic acids and volatile terpenes, trade routes and ritual uses of incense from antiquity to today.",
    key_topics: '["frankincense", "olibanum resin", "boswellic acids"]',
    wikidata_qid: null,
  },
  { id: 30003, code: "AX8", axis_code: "AX8", name: "Mémoire olfactive", description: "", key_topics: "olfactory memory; odor-evoked memory", wikidata_qid: null },
  // Deux axes portent le même code : la recherche par code rend les deux.
  { id: 1, code: "AX1", axis_code: "AX1", name: "Chimie des volatils", description: "", key_topics: null, wikidata_qid: null },
  { id: 30001, code: "AX1", axis_code: "AX1", name: "Chimie des volatils (bis)", description: "", key_topics: null, wikidata_qid: null },
];

/** Liens plante–molécule : le limonène est déjà relié à Boswellia sacra, l'acide élémolique non. */
export const PLANT_MOLECULES: Ligne[] = [{ plant_id: 150008, molecule_id: 51, role: "majeur", source: "LOTUS" }];

/**
 * Fiches de bibliography_entries. Les trois premiers DOI sont ceux de la réponse enregistrée
 * (server/test-support/pilote/reponses) : un titre concordant, un titre qui n'est pas celui de
 * l'article (le DOI est celui d'un article sur la lavande), un DOI inconnu d'OpenAlex.
 */
export const FICHES: Ligne[] = [
  { id: 901, entry_key: "saito1992", title: "Transgenic medicinal plants : Agrobacterium-mediated foreign gene transfer and production of secondary metabolites", year: 1992, doi: "10.1021/np50080a001", pmid: null, journal: "Journal of Natural Products", created_at: new Date("2025-06-02T10:00:00Z"), linked_plant_ids: [150008], linked_molecule_ids: null },
  { id: 902, entry_key: "ifra49", title: "IFRA Standards Library — 49th Amendment", year: 2020, doi: "https://doi.org/10.5530/pc.2015.3.7", pmid: null, journal: null, created_at: new Date("2026-03-04T09:12:00Z"), linked_plant_ids: null, linked_molecule_ids: null },
  { id: 903, entry_key: "inconnu2001", title: "Un article que personne ne connaît", year: 2001, doi: "10.9999/perfumum.introuvable.2001", pmid: null, journal: null, created_at: new Date("2026-03-04T09:12:30Z"), linked_plant_ids: '["150008"]', linked_molecule_ids: null },
  { id: 904, entry_key: "sans-doi", title: "Traité des parfums (édition de 1900)", year: 1900, doi: null, pmid: null, journal: null, created_at: new Date("2024-01-15T08:00:00Z"), linked_plant_ids: [30013], linked_molecule_ids: [30002] },
  // Le même DOI que la fiche 901, écrit en majuscules, et une autre année : un doublon et un désaccord d'année.
  { id: 905, entry_key: "saito1989", title: "Transgenic Medicinal Plants: Agrobacterium-Mediated Foreign Gene Transfer and Production of Secondary Metabolites", year: 1989, doi: "10.1021/NP50080A001", pmid: null, journal: null, created_at: new Date("2026-03-04T09:13:00Z"), linked_plant_ids: null, linked_molecule_ids: null },
];

export const LIENS_BIBLIO: Ligne[] = [
  { id: 7001, bibliography_id: 901, entity_type: "plant", entity_id: 150008, link_type: "supporting", notes: "Relu", created_at: new Date("2025-06-02T10:05:00Z") },
  { id: 7002, bibliography_id: 902, entity_type: "plant", entity_id: 150008, link_type: "primary_source", notes: "Lié automatiquement par LLM", created_at: new Date("2026-03-04T09:12:00Z") },
  { id: 7003, bibliography_id: 903, entity_type: "plant", entity_id: 150008, link_type: "primary_source", notes: "Lié automatiquement par LLM", created_at: new Date("2026-03-04T09:12:30Z") },
  { id: 7004, bibliography_id: 904, entity_type: "molecule", entity_id: 30002, link_type: "historical", notes: null, created_at: new Date("2024-01-15T08:00:00Z") },
  { id: 7005, bibliography_id: 904, entity_type: "plant", entity_id: 150008, link_type: "historical", notes: "Tabulation\tet retour\nà la ligne dans la note", created_at: new Date("2024-01-15T08:00:00Z") },
];

export const LIENS_AXES: Ligne[] = [{ id: 8001, bibliography_id: 901, axis_id: 4, relevance: "primaire", notes: null, created_at: new Date("2025-07-01T00:00:00Z") }];

const fiche = (id: unknown) => FICHES.find(f => f.id === id);

export type BaseSynthetique = { lire: LecteurBase; instructions: string[] };

/** Bâtit un lecteur sur la base synthétique. Chaque appel a sa propre liste d'instructions. */
export function baseSynthetique(): BaseSynthetique {
  const instructions: string[] = [];
  const lire: LecteurBase = async (sql, params = []) => {
    instructions.push(sql);
    const table = /\bFROM\s+(\w+)/i.exec(sql)?.[1] ?? "";
    const propre = sql.replace(/\s+/g, " ");

    const entites = table === "plants" ? PLANTES : table === "molecules" ? MOLECULES : table === "research_axes" ? AXES : null;
    if (entites) {
      if (/WHERE id = \?/.test(propre)) return entites.filter(e => e.id === params[0]);
      if (/WHERE id > \?/.test(propre)) return entites.filter(e => (e.id as number) > (params[0] as number)).sort((a, b) => (a.id as number) - (b.id as number));
      if (/LIKE \?/.test(propre)) {
        const motif = String(params[0]).replace(/%/g, "").toLowerCase();
        const exact = String(params[1] ?? "");
        return entites.filter(
          e =>
            String(e.name ?? "").toLowerCase().includes(motif) ||
            String(e.latin_name ?? "").toLowerCase().includes(motif) ||
            e.code === exact ||
            e.cas_number === exact
        );
      }
      return [...entites].sort((a, b) => (a.id as number) - (b.id as number));
    }

    if (table === "plant_molecules") {
      const [moi, autre] = /WHERE plant_id = \?/.test(propre) ? (["plant_id", "molecule_id"] as const) : (["molecule_id", "plant_id"] as const);
      return PLANT_MOLECULES.filter(l => l[moi] === params[0]).map(l => ({ autre: l[autre], role: l.role, source: l.source }));
    }

    if (table === "bibliography_entity_links") {
      return LIENS_BIBLIO.filter(l => l.entity_type === params[0] && l.entity_id === params[1]).map(l => {
        const f = fiche(l.bibliography_id);
        return { lien_id: l.id, type_lien: l.link_type, note: l.notes, date_lien: l.created_at, fiche_id: f?.id, titre: f?.title, annee: f?.year, doi: f?.doi, pmid: f?.pmid, revue: f?.journal };
      });
    }
    if (table === "bibliography_axis_links") {
      return LIENS_AXES.filter(l => l.axis_id === params[0]).map(l => {
        const f = fiche(l.bibliography_id);
        return { lien_id: l.id, type_lien: l.relevance, note: l.notes, date_lien: l.created_at, fiche_id: f?.id, titre: f?.title, annee: f?.year, doi: f?.doi, pmid: f?.pmid, revue: f?.journal };
      });
    }
    if (table === "bibliography_entries") {
      const colonne = /b\.(linked_\w+_ids) IS NOT NULL/.exec(propre)?.[1];
      if (colonne) {
        return FICHES.filter(f => f[colonne] !== null).map(f => ({ fiche_id: f.id, titre: f.title, annee: f.year, doi: f.doi, pmid: f.pmid, revue: f.journal, date_lien: f.created_at, identifiants: f[colonne] }));
      }
      if (/doi IS NOT NULL/.test(propre)) return FICHES.filter(f => f.doi).map(f => ({ id: f.id, entry_key: f.entry_key, title: f.title, year: f.year, doi: f.doi }));
    }
    // Les autres tables de liens sont vides dans cette base.
    return [];
  };
  return { lire, instructions };
}
