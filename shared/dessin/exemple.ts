/**
 * Lot R4 : un portrait d'exemple, pour la page « Lire une figure » et les tests. Tout y est inventé :
 * noms, articles, années. Aucune donnée de la base, aucune note de Ted.
 */
import { assemblerPortrait, type GroupeBrut, type MarqueBrute } from "./assembler";
import { REGLE_DE_DISPOSITION } from "./portrait";
import type { SpecPortrait } from "./spec";
import type { Provenance } from "../provenance";

const ligne = (table: string, id: string, provenance: Provenance, temoin: number | null = null) => ({ table, ligne: id, provenance, temoin });

const marque = (type: string, id: number, nom: string, lignes: MarqueBrute["lignes"], details: MarqueBrute["details"] = [], dansLaVue = false): MarqueBrute => ({
  type,
  id,
  nom,
  adresse: null,
  details,
  dansLaVue,
  lignes,
});

const groupe = (cle: string, libelle: string, marques: MarqueBrute[], absence: string, extra: Partial<GroupeBrut> = {}): GroupeBrut => ({
  cle,
  libelle,
  regle: "",
  absence,
  genre: "marques",
  marques,
  ...extra,
});

/** L'exemple : une espèce inventée, des marques dans quatre couronnes, la couronne du corps vide. */
export const EXEMPLE_DE_PORTRAIT: SpecPortrait = assemblerPortrait({
  instantane: "2026-12-24T12:00:00.000Z",
  centre: { type: "plante", id: 1, nom: "Herbe d'exemple", nomLatin: "Exemplaria inventa", nature: "espèce", adresse: "/lire-une-figure" },
  articles: new Map([
    [901, { annee: 1998, titre: "Une analyse inventée des huiles d'exemple", revue: "Revue imaginaire" }],
    [902, { annee: 2011, titre: "Composés supposés d'une herbe d'exemple", revue: "Cahiers fictifs" }],
    [903, { annee: 2019, titre: "Relecture d'une herbe qui n'existe pas", revue: null }],
    [904, { annee: 2004, titre: "Un article qui traite de l'herbe d'exemple", revue: "Revue imaginaire" }],
  ]),
  couronnes: [
    {
      echelle: "moléculaire",
      libelle: "Moléculaire",
      voile: [],
      groupes: [
        groupe(
          "contient:sortant:molécule",
          "Molécules qu'elle contient",
          [
            marque("molécule", 11, "inventol", [ligne("plant_molecules", "1-11", "B"), ligne("litterature_liens", "1", "V", 901), ligne("litterature_liens", "2", "L", 902), ligne("litterature_liens", "3", "L", 903)], [{ cle: "source", libelle: "source", valeur: "LOTUS (Wikidata)" }], true),
            marque("molécule", 12, "fictone", [ligne("litterature_liens", "4", "L", 902), ligne("litterature_liens", "5", "L", 903)], [], true),
            marque("molécule", 13, "imaginène", [ligne("plant_molecules", "1-13", "B"), ligne("litterature_liens", "6", "L", 901)], [{ cle: "source", libelle: "source", valeur: "LOTUS (Wikidata)" }], true),
            marque("molécule", 14, "supposal", [ligne("plant_molecules", "1-14", "B")], [{ cle: "source", libelle: "source", valeur: "Catalogue inventé" }], true),
            marque("molécule", 15, "rêvanol", [ligne("plant_molecules", "1-15", "B")], [], true),
            marque("molécule", 16, "chimérol", [ligne("plant_molecules", "1-16", "H")], [], true),
            marque("molécule", 17, "proposine", [ligne("plant_molecules", "1-17", "P")], [], true),
          ],
          "aucune molécule"
        ),
      ],
    },
    {
      echelle: "matière",
      libelle: "Matière",
      voile: [],
      groupes: [
        groupe("issue_de:entrant:matière", "Matières premières qui en sont issues", [marque("matière", 21, "Résine d'exemple", [ligne("raw_materials", "21", "B")], [], true)], "aucune matière première"),
        groupe("variete_de:entrant:plante", "Ses variétés", [marque("plante", 22, "Herbe d'exemple naine", [ligne("plante_rattachements", "7", "B")], [], true)], "aucun rattachement"),
      ],
    },
    {
      echelle: "objet",
      libelle: "Objet",
      voile: [],
      groupes: [
        groupe("recettes_par_matiere", "Recettes qui emploient une de ses matières", [marque("recette", 31, "Recette inventée", [ligne("recette_raw_materials", "31", "B")], [{ cle: "par", libelle: "par la matière", valeur: "Résine d'exemple" }])], "aucune recette"),
        groupe("recettes_nommant", "Recettes qui la nomment dans leur texte", [marque("recette", 32, "Recette du conte", [ligne("recettes", "32", "D")])], "aucune recette ne la nomme", {
          calculee: true,
          mention: k => `${k} recette${k > 1 ? "s" : ""} ${k > 1 ? "nomment" : "nomme"} cette plante dans leur texte (calculé)`,
        }),
      ],
    },
    {
      echelle: "corps",
      libelle: "Corps",
      voile: ["profil olfactif en prose, sans auteur ni source"],
      groupes: [
        groupe("experiences", "Expériences olfactives", [], "aucune expérience olfactive"),
        groupe("descripteurs", "Descripteurs attribués à la plante", [], "aucun descripteur"),
      ],
    },
    {
      echelle: "espace",
      libelle: "Espace",
      voile: [],
      groupes: [
        groupe("terroirs", "Terroirs", [marque("terroir", 51, "Terroir imaginaire", [ligne("plant_terroirs", "51", "B")], [{ cle: "coordonnees", libelle: "coordonnées", valeur: "sans coordonnées" }])], "aucun terroir"),
        groupe("fils_narratifs", "Fils narratifs", [marque("fil narratif", 52, "Un récit inventé", [ligne("story_elements", "52", "B")], [{ cle: "role", libelle: "rôle dans le récit", valeur: "contexte" }])], "aucun fil narratif"),
      ],
    },
  ],
  traites: [{ table: "bibliography_entity_links", ligne: "61", provenance: "H", temoin: 904 }],
  regles: { convention: "exemple", disposition: REGLE_DE_DISPOSITION, couchesCalculees: ["recettes_nommant"] },
});
