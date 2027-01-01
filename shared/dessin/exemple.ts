/**
 * Lot R4 : un portrait d'exemple, pour la page « Lire une figure » et les tests. Tout y est inventé :
 * noms, articles, années. Aucune donnée de la base, aucune note de Ted.
 */
import { assemblerPortrait, type GroupeBrut, type MarqueBrute } from "./assembler";
import { REGLE_DE_LA_COROLLE } from "./corolle";
import { REGLE_DE_DISPOSITION } from "./portrait";
import { assemblerRelations, type GroupeBrutDeRelations } from "./relations";
import type { SpecPortrait, SpecRelations } from "./spec";
import type { Echelle } from "./teintes";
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

// ——— Lot X2 : une corolle d'exemple ———

/** Une marque que `k` articles inventés relient à la fiche ; sans article, une ligne du sigle donné. */
const marqueDeCorolle = (type: string, id: number, nom: string, k: number, sigle: Provenance, table: string): MarqueBrute =>
  marque(type, id, nom, k > 0 ? Array.from({ length: k }, (_, j) => ligne(table, `${id}-${j}`, j === 0 && sigle === "V" ? "V" : "L", 950 + ((id * 3 + j * 5) % 24))) : [ligne(table, String(id), sigle)], [], true);

const secteur = (cle: string, libelle: string, echelle: Echelle | null, marques: MarqueBrute[], absence: string, extra: Partial<GroupeBrutDeRelations> = {}): GroupeBrutDeRelations => ({
  ...groupe(cle, libelle, marques, absence),
  echelle,
  ...extra,
});

const MOLECULES_D_EXEMPLE: Array<[string, number, Provenance]> = [
  ["inventol", 19, "V"],
  ["fictone", 9, "L"],
  ["imaginène", 6, "L"],
  ["supposal", 4, "L"],
  ["rêvanol", 3, "V"],
  ["chimérol", 2, "L"],
  ["songeal", 2, "L"],
  ["fabulène", 1, "L"],
  ["mirageol", 1, "L"],
  ["illusone", 1, "L"],
  ["prétendal", 1, "L"],
  ["hypothol", 0, "B"],
  ["conjectone", 0, "B"],
  ["héritol", 0, "H"],
  ["proposine", 0, "P"],
  ["peut-êtrol", 0, "B"],
];

/** L'exemple : la même herbe inventée, vue par ses relations. Vingt-quatre articles inventés, de 1962 à 2021. */
export const EXEMPLE_DE_COROLLE: SpecRelations = assemblerRelations({
  instantane: "2026-12-31T12:00:00.000Z",
  centre: { type: "plante", id: 1, nom: "Herbe d'exemple", nomLatin: "Exemplaria inventa", nature: "espèce", adresse: "/lire-une-figure" },
  articles: new Map(Array.from({ length: 24 }, (_, i) => [950 + i, { annee: i === 23 ? null : 1962 + ((i * 13) % 60), titre: `Article inventé n° ${i + 1}`, revue: i % 2 ? "Revue imaginaire" : "Cahiers fictifs" }])),
  groupes: [
    secteur(
      "contient:sortant:molécule",
      "Molécules qu'elle contient",
      "moléculaire",
      MOLECULES_D_EXEMPLE.map(([nom, k, sigle], i) => marqueDeCorolle("molécule", 11 + i, nom, k, sigle, "plant_molecules")),
      "aucune molécule"
    ),
    secteur("issue_de:entrant:matière", "Préparations qui en sont issues", "matière", [marqueDeCorolle("matière", 41, "Herbe d'exemple, résine", 2, "L", "raw_materials"), marqueDeCorolle("matière", 42, "Herbe d'exemple, eau distillée", 0, "B", "raw_materials")], "aucune préparation"),
    secteur("variete_de:entrant:plante", "Ses variétés", "matière", [marqueDeCorolle("plante", 51, "Herbe d'exemple naine", 0, "B", "plante_rattachements")], "aucun rattachement"),
    secteur("porte_sur:entrant:énoncé", "Énoncés du projet", null, [marqueDeCorolle("énoncé", 61, "Herbe d'exemple — fumée du matin", 0, "N", "enonces"), marqueDeCorolle("énoncé", 62, "Herbe d'exemple — offrande inventée", 0, "N", "enonces")], "aucun énoncé"),
    secteur("experiences", "Expériences olfactives", "corps", [], "aucune expérience olfactive"),
    secteur("descripteurs", "Descripteurs attribués à la plante", "corps", [], "aucun descripteur"),
    secteur("terroirs", "Terroirs", "espace", [marqueDeCorolle("terroir", 71, "Terroir imaginaire", 1, "L", "plant_terroirs"), marqueDeCorolle("terroir", 72, "Vallée fictive", 0, "B", "plant_terroirs"), marqueDeCorolle("terroir", 73, "Plateau supposé", 0, "B", "plant_terroirs")], "aucun terroir"),
  ],
  regles: { convention: "exemple", disposition: REGLE_DE_LA_COROLLE, couchesCalculees: [], plafonds: [], sansDate: [] },
  categories: [],
  limite: 400,
  offset: 0,
  garder: () => true,
});
