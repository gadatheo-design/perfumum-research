/**
 * Lot V1 : la lecture du vocabulaire. Un seul endroit décide de ce qu'un visiteur voit : les concepts
 * « publié », et les liens entre eux. Avant la migration, les tables manquent : le vocabulaire est vide
 * et le site garde le glossaire d'avant. Aucune écriture.
 */
import { withMysqlConnection } from "../db/mysqlPool";
import { raisonDuClassement } from "../db/colonnesFouillees";
import type { RaisonDuResultat } from "../../shared/raisonDuResultat";
import { classeur, HORS_RESULTAT, type Classement } from "../../shared/comparerLesMots";
import { comparerNaturel } from "../../shared/ordreNaturel";
import { TYPES_D_ALIGNEMENT, termePrefere, type ConceptDuVocabulaire, type TypeDAlignement } from "../../shared/concepts";

function tableAbsente(erreur: unknown): boolean {
  const e = erreur as { code?: string; errno?: number; cause?: unknown };
  return e?.code === "ER_NO_SUCH_TABLE" || e?.errno === 1146 || (!!e?.cause && tableAbsente(e.cause));
}

/** Tous les concepts, brouillons compris : pour l'export et les filtres du serveur, jamais rendus tels quels. */
export async function tousLesConcepts(): Promise<ConceptDuVocabulaire[]> {
  try {
    return await withMysqlConnection(async conn => {
      const lire = async (sql: string) => (await conn.query(sql))[0] as Array<Record<string, any>>;
      const concepts = await lire("SELECT id, cle, statut, definition, definition_source, note, categorie, remplace_par FROM concepts");
      if (!concepts.length) return [];
      const libelles = Map.groupBy(await lire("SELECT concept_id, forme, langue, genre, source FROM concept_libelles ORDER BY id"), l => l.concept_id);
      const liens = Map.groupBy(await lire("SELECT concept_id, type, cible_concept_id, cible_uri, provenance FROM concept_liens ORDER BY id"), l => l.concept_id);
      const origines = Map.groupBy(await lire("SELECT concept_id, table_nom, ligne_id FROM concept_origines ORDER BY id"), l => l.concept_id);
      const cles = new Map(concepts.map(c => [c.id, c.cle as string]));
      return concepts
        .map(c => ({
          id: c.id,
          cle: c.cle,
          statut: c.statut,
          definition: c.definition,
          definitionSource: c.definition_source,
          note: c.note,
          categorie: c.categorie,
          remplacePar: c.remplace_par,
          libelles: (libelles.get(c.id) ?? []).map(l => ({ forme: l.forme, langue: l.langue, genre: l.genre, source: l.source })),
          liens: (liens.get(c.id) ?? []).map(l => ({ type: l.type, cle: cles.get(l.cible_concept_id) ?? null, uri: l.cible_uri, provenance: l.provenance })),
          origines: (origines.get(c.id) ?? []).map(o => ({ table: o.table_nom, id: o.ligne_id })),
        }))
        .sort((a, b) => comparerNaturel(termePrefere(a), termePrefere(b)) || a.id - b.id);
    });
  } catch (erreur) {
    if (tableAbsente(erreur)) return [];
    throw erreur;
  }
}

const publies = async () => (await tousLesConcepts()).filter(c => c.statut === "publié");
const formes = (c: ConceptDuVocabulaire, genre: string) => c.libelles.filter(l => l.genre === genre).map(l => l.forme).sort(comparerNaturel);

/** La liste de /glossaire ; vide tant qu'aucun concept n'est publié. */
export async function listeDesConcepts() {
  return (await publies()).map(c => ({ cle: c.cle, terme: termePrefere(c), definition: c.definition, categorie: c.categorie, synonymes: formes(c, "synonyme"), note: c.note }));
}

/** La page d'un concept publié, ou null. */
export async function lireUnConcept(cle: string) {
  const tous = await publies();
  const c = tous.find(x => x.cle === cle);
  if (!c) return null;
  const court = (x: ConceptDuVocabulaire) => ({ cle: x.cle, terme: termePrefere(x) });
  const visent = (de: ConceptDuVocabulaire, type: string, vers: ConceptDuVocabulaire) => de.liens.some(l => l.type === type && l.cle === vers.cle);
  return {
    ...court(c),
    definition: c.definition,
    definitionSource: c.definitionSource,
    note: c.note,
    categorie: c.categorie,
    // Les formes cachées servent à trouver, pas à lire.
    libelles: c.libelles.filter(l => l.genre !== "caché").map(({ forme, langue, genre }) => ({ forme, langue, genre })),
    plusLarges: tous.filter(x => visent(c, "plus_large", x)).map(court),
    plusPrecis: tous.filter(x => visent(x, "plus_large", c)).map(court),
    associes: tous.filter(x => visent(c, "associé", x) || visent(x, "associé", c)).map(court),
    alignements: c.liens
      .filter(l => l.uri && (TYPES_D_ALIGNEMENT as readonly string[]).includes(l.type))
      .map(l => ({ type: l.type as TypeDAlignement, uri: l.uri!, provenance: l.provenance! })),
    origines: c.origines,
  };
}
export type PageDeConcept = NonNullable<Awaited<ReturnType<typeof lireUnConcept>>>;

/** Les lignes de `glossary` qu'un visiteur ne lit plus : Ted a retiré ou mis en attente leur concept. */
export async function glossaireHorsPublic(): Promise<Set<number>> {
  return new Set((await tousLesConcepts()).filter(c => c.statut !== "publié").flatMap(c => c.origines.filter(o => o.table === "glossary").map(o => o.id)));
}

/**
 * La recherche générale dans le vocabulaire, à la règle du lot L0 : chaque nom du concept, formes cachées
 * comprises, vaut comme un nom. Null tant qu'aucun concept n'est publié : l'appelant lit alors `glossary`.
 */
/** Lot S2 : un libellé trouvé qui n'est pas celui que la liste affiche se nomme. */
const raisonDuConcept = (affiche: string, forme: string, classement: Classement): RaisonDuResultat | null =>
  classement.champ === 0 && forme !== affiche ? { champ: "autre nom", synonyme: forme, ...(classement.rang > 5 ? { terme: classement.terme } : {}) } : raisonDuClassement(["nom", "définition"], classement);

export async function chercherDesConcepts(classer: ReturnType<typeof classeur>, limite: number) {
  const tous = await publies();
  if (!tous.length) return null;
  const retenus = tous
    .map(c => ({ c, ...c.libelles.map(l => ({ forme: l.forme, classement: classer([l.forme, c.definition]) })).reduce((a, b) => (b.classement.rang < a.classement.rang ? b : a), { forme: "", classement: { rang: HORS_RESULTAT, terme: "", champ: 0 } as Classement }) }))
    .filter(x => x.classement.rang < HORS_RESULTAT)
    .sort((a, b) => a.classement.rang - b.classement.rang);
  return {
    trouvees: retenus.length,
    lignes: retenus.slice(0, limite).map(({ c, forme, classement }) => ({ ligne: { id: c.id, term: termePrefere(c), definition: c.definition ?? "", category: c.categorie ?? undefined, cle: c.cle }, classement, raison: raisonDuConcept(termePrefere(c), forme, classement) })),
  };
}
