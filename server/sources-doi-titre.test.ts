/**
 * Lot L2, suite 2 : retrouver le DOI d'une fiche par son titre — ce qui se calcule sans base.
 *
 * Le titre nettoyé, la demande envoyée à OpenAlex, le nom du premier auteur, le libellé d'un
 * candidat, et le classement « probable » / « à relire ». Les articles viennent des réponses
 * enregistrées (server/test-support/openalex/doi-titre-*.json) ; aucune donnée de Ted.
 */
import { describe, expect, it } from "vitest";
import type { OpenAlexList, OpenAlexWork } from "./_core/openalex";
import {
  CHAMPS_RECHERCHE,
  classerResultat,
  demandeDeRecherche,
  libelleDe,
  lireLibelle,
  nettoyerTitre,
  nomDuPremierAuteur,
  RESULTATS_PAR_FICHE,
  texteDeRecherche,
} from "./sources/doiParTitre";
import { FICHES_DOI_TITRE, lireEnregistrement } from "./test-support/sources/doi-titre";

const resultats = (nom: string) => (lireEnregistrement(nom).corps as OpenAlexList<OpenAlexWork>).results;

describe("le titre cherché", () => {
  it("retire la parenthèse finale « (Auteur, année) », les mentions entre crochets et les crochets", () => {
    expect(nettoyerTitre("Scents of endangered plants (Kaiser, 2004)")).toBe("Scents of endangered plants");
    expect(nettoyerTitre("[titre provisoire] Night orchids of the coast")).toBe("Night orchids of the coast");
    expect(nettoyerTitre("Night orchids [titre provisoire, à reprendre] of the coast")).toBe("Night orchids of the coast");
    expect(nettoyerTitre("Linalool oxide production [à vérifier]")).toBe("Linalool oxide production");
    expect(nettoyerTitre("The [revised] chemistry of rose oil")).toBe("The revised chemistry of rose oil");
    expect(nettoyerTitre("[titre provisoire] Rose oil (Dupont, 1998) —")).toBe("Rose oil");
    expect(nettoyerTitre("  ")).toBe("");
    expect(nettoyerTitre(null)).toBe("");
  });

  it("garde une parenthèse qui n'est pas « (Auteur, année) »", () => {
    expect(nettoyerTitre("Essential oil of rose (Rosa damascena)")).toBe("Essential oil of rose (Rosa damascena)");
  });

  it("le texte envoyé à OpenAlex n'a ni ponctuation ni opérateur", () => {
    expect(texteDeRecherche("Vanishing flora—lost chemistry: scents AND plants (Rosa)")).toBe("vanishing flora lost chemistry scents and plants rosa");
    expect(texteDeRecherche("NOT \"quoted\" OR, this")).toBe("not quoted or this");
  });

  it("la demande : titre nettoyé, année ± 1 si la fiche en a une, 5 résultats", () => {
    expect(demandeDeRecherche({ titre: "Night orchids (Dupont, 1998)", annee: 1998 })).toEqual({
      search: "night orchids",
      filter: "publication_year:1997-1999",
      perPage: RESULTATS_PAR_FICHE,
      select: CHAMPS_RECHERCHE,
    });
    expect(demandeDeRecherche({ titre: "Night orchids", annee: null })?.filter).toBeUndefined();
    expect(demandeDeRecherche({ titre: "[titre provisoire]", annee: 2000 })).toBeNull();
    expect(RESULTATS_PAR_FICHE).toBe(5);
  });
});

describe("le premier auteur", () => {
  it("se lit dans les formes courantes d'une liste écrite à la main", () => {
    expect(nomDuPremierAuteur("Poyton, C. N.; Cheesman, M. J.")).toBe("Poyton");
    expect(nomDuPremierAuteur("C. N. Poyton and M. J. Cheesman")).toBe("Poyton");
    expect(nomDuPremierAuteur("Poyton C.N. & Cheesman M.J.")).toBe("Poyton");
    expect(nomDuPremierAuteur("de la Fontaine, J.")).toBe("de la Fontaine");
    expect(nomDuPremierAuteur(null)).toBeNull();
    expect(nomDuPremierAuteur("  ")).toBeNull();
  });
});

describe("le libellé d'un candidat", () => {
  it("titre · année · premiers auteurs, et se relit", () => {
    const [w] = resultats("doi-titre-a");
    const libelle = libelleDe(w);
    expect(libelle).toMatch(/^Effects of Lavender and Linalool .* · 2015 · Curtis Nicholas Poyton, .* et al\.$|^Effects of Lavender and Linalool .* · 2015 · Curtis Nicholas Poyton, [^·]+$/);
    expect(lireLibelle(libelle)).toEqual({ titre: w.title, annee: 2015 });
  });

  it("un titre qui porte « · » se relit entier ; un titre trop long est coupé, l'année et les auteurs restent", () => {
    const w: OpenAlexWork = { title: "Part one · part two", publication_year: 1999, authorships: [{ author: { display_name: "A. Fictif" } }] };
    expect(lireLibelle(libelleDe(w))).toEqual({ titre: "Part one · part two", annee: 1999 });
    const long = libelleDe({ title: "x".repeat(900), publication_year: 2001, authorships: [] });
    expect(long.length).toBeLessThanOrEqual(500);
    expect(long).toMatch(/… · 2001 · auteurs inconnus$/);
    expect(libelleDe({ title: "Sans année", authorships: [] })).toBe("Sans année · année inconnue · auteurs inconnus");
  });
});

describe("le classement d'un résultat", () => {
  const [a] = FICHES_DOI_TITRE;
  const c = FICHES_DOI_TITRE[2];

  it("« probable » : titre concordant et année à ± 1 ; l'indice dit le premier auteur", () => {
    const [premier, second] = resultats("doi-titre-a");
    const k = classerResultat(a, premier, { rang: 1, sur: 4 });
    expect(k).toMatchObject({ classe: "probable", titreConcordant: true, ecartAnnee: 0, auteurRetrouve: true });
    expect(k.indice).toBe("probable · titre concordant · année 2015 (écart 0) · premier auteur « Poyton » retrouvé · rang OpenAlex 1 sur 4");
    const autre = classerResultat(a, second, { rang: 2, sur: 4 });
    expect(autre.classe).toBe("à relire");
    expect(autre.indice.startsWith("à relire · titre différent")).toBe(true);
    expect(autre.rang).toBeGreaterThan(k.rang);
  });

  it("sans année sur la fiche, un titre concordant reste « à relire »", () => {
    const [premier] = resultats("doi-titre-c");
    const k = classerResultat(c, premier, { rang: 1, sur: 5 });
    expect(k).toMatchObject({ classe: "à relire", titreConcordant: true, ecartAnnee: null, auteurRetrouve: null });
    expect(k.indice).toContain("la fiche n'a pas d'année");
    expect(k.indice).toContain("la fiche n'a pas d'auteur");
  });

  it("une année à plus d'un an d'écart fait « à relire », même avec le même titre", () => {
    const [premier] = resultats("doi-titre-a");
    expect(classerResultat({ ...a, annee: 2012 }, premier, { rang: 1, sur: 1 }).classe).toBe("à relire");
    expect(classerResultat({ ...a, annee: 2016 }, premier, { rang: 1, sur: 1 }).classe).toBe("probable");
  });
});
