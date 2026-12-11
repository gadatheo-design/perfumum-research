/**
 * Paquets « perfumum-lot-notion/1 » inventés, pour les tests du lot L2.
 *
 * Aucune donnée réelle : titres, DOI (préfixe 10.5555, réservé aux
 * exemples), identifiants Notion et énoncés sont fabriqués. Le vrai paquet
 * de Ted n'entre jamais dans le dépôt.
 */

export type PaquetSynthetique = Record<string, any>;

export function paquetSynthetique(): PaquetSynthetique {
  return {
    format: "perfumum-lot-notion/1",
    cree_le: "2026-12-11T10:00:00Z",
    origine: "paquet synthétique de test",
    entrees: [
      {
        cle: "E0001", doi: "10.5555/l2-test.0001", titre: "Volatils fictifs d'une résine imaginaire",
        auteurs: ["Exemple, A.", "Fictif, B."], annee: 2020, type: "article", url: null, origine: "test",
        titre_openalex: "Volatils fictifs d'une résine imaginaire", annee_openalex: 2020, statut_doi: "trouvé",
        a_regarder: null, id_sur_le_site: null,
      },
      {
        cle: "E0002", doi: null, titre: "Un livre inventé sur les parfums anciens",
        auteurs: "Auteur, C.", annee: 1999, type: "livre", url: "https://exemple.test/livre", origine: "test",
        titre_openalex: null, annee_openalex: null, statut_doi: "sans DOI", a_regarder: "vérifier l'édition",
        id_sur_le_site: null,
      },
      {
        cle: "E0003", doi: "https://doi.org/10.5555/L2-TEST.0003", titre: "Une fiche déjà sur le site (test)",
        auteurs: null, annee: 2011, type: "article", url: null, origine: "test",
        titre_openalex: null, annee_openalex: null, statut_doi: "trouvé", a_regarder: null, id_sur_le_site: null,
      },
    ],
    documents: [
      {
        notion_id: "l2test-doc-0001", titre: "Analyse fictive n° 1", type: "Analyse", nature: "analyse",
        ligne_de_la_base: "ligne 1", rubrique: "Résines", pourquoi: null,
        indices_origine: ["style télégraphique"], entrees: ["E0001", "E0002"],
        texte_markdown: "# Analyse fictive\n\nUn texte **inventé** pour le test.",
      },
      {
        notion_id: "l2test-doc-0002", titre: "Page d'association fictive", type: "Page citée", nature: "association",
        ligne_de_la_base: null, rubrique: null, pourquoi: "page d'association signalée",
        indices_origine: null, entrees: [], texte_markdown: "Liste de liens.",
      },
    ],
    enonces: [
      {
        cle: "corpus-v0.1#T1", assertion: "La résine imaginaire émet un volatil fictif à la chauffe.",
        sujet: "Résine imaginaire", predicat: "émet", objet: "Volatil fictif", type_de_relation: "Taxon ↔ Molécule",
        statut: "Canonique", niveau_de_preuve: "Primaire", confiance: "Haute", justification: "test",
        conditions: "chauffe douce", mecanisme: "pyrolyse", type_de_transformation: "thermique",
        entree_avant_transformation: "résine", entree_apres_transformation: "fumée",
        produits_emissions: "volatil fictif", effet_olfactif: "boisé", echelle: "laboratoire",
        reversibilite: "irréversible", processus_central: "combustion", etiquettes: ["test", "résine"],
        sources_texte: "Exemple 2020", date_de_verification: "2026-12-01",
        documents_sources: ["l2test-doc-0001"], entrees: ["E0001"],
        sujet_sur_le_site: null, objet_sur_le_site: null,
      },
      {
        cle: "corpus-v0.1#T2", assertion: "Un énoncé fictif encore à vérifier.",
        sujet: "Entrée fictive", predicat: "évoque", objet: "Contexte fictif", type_de_relation: "Entrée ↔ Contexte",
        statut: "À vérifier", niveau_de_preuve: "Secondaire", confiance: null, justification: null,
        conditions: null, mecanisme: null, type_de_transformation: null, entree_avant_transformation: null,
        entree_apres_transformation: null, produits_emissions: null, effet_olfactif: null, echelle: null,
        reversibilite: null, processus_central: null, etiquettes: null, sources_texte: null,
        date_de_verification: null, documents_sources: [], entrees: ["E0002"],
        sujet_sur_le_site: null, objet_sur_le_site: null,
      },
    ],
    termes: [
      { Titre: "Terme fictif", Type: "concept", Statut: "Canonique", Axes: ["AX1"], Contextes: ["A1"], "Molécules": [], "Résumé (SEO)": "Un terme inventé." },
    ],
    lieux_periodes: [
      { Nom: "Lieu fictif antique", Type: "site", "Coordonnées": "45.5, 4.25", "Début": "-300", Fin: "200", "Échelle": "locale", Tags: ["test"], "Résumé": "Un lieu inventé." },
    ],
  };
}

export const texteDuPaquet = (paquet: PaquetSynthetique) => JSON.stringify(paquet, null, 2);

/**
 * Le même paquet, avec d'autres clés, DOI et titres : pour qu'une suite
 * n'aille pas reconnaître les fiches qu'une autre, lancée en parallèle,
 * vient de créer.
 */
export function paquetVariante(nom: string): PaquetSynthetique {
  const texte = JSON.stringify(paquetSynthetique())
    .replaceAll("l2test-", `${nom}-`)
    .replaceAll("l2-test.", `${nom}.`)
    .replaceAll("L2-TEST.", `${nom.toUpperCase()}.`)
    .replaceAll("corpus-v0.1#T", `corpus-v0.1#${nom}-`);
  const paquet = JSON.parse(texte);
  for (const e of paquet.entrees) e.titre = `${e.titre} (${nom})`;
  for (const t of paquet.termes) t.Titre = `${t.Titre} ${nom}`;
  for (const l of paquet.lieux_periodes) l.Nom = `${l.Nom} ${nom}`;
  paquet.origine = `paquet synthétique de test (${nom})`;
  return paquet;
}
