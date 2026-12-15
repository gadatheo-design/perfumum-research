/**
 * Lot L3 : les cas sur base des liens de littérature, joués l'un après l'autre dans un seul
 * fichier. Les suites d'intégration tournent en parallèle ; ces cas partagent des DOI et des
 * identifiants Wikidata (réponses enregistrées du pilote) : joués en même temps, ils se
 * gêneraient. Chaque cas installe ce qu'il lui faut et le retire à la fin.
 */
import { describe } from "vitest";
import { casLotusEnMasse } from "./litterature-lotus.cas";
import { casEnregistrerLesCandidats } from "./litterature-candidats.cas";
import { casFileQuotidienne } from "./litterature-file.cas";
import { casAffichage } from "./litterature-affichage.cas";
import { casControle } from "./litterature-controle.cas";
import { casBibliographiePaginee } from "./litterature-bibliographie.cas";
import { casLotusParTaxon } from "./litterature-lotus-taxon.cas";

describe("lot L3 — méthode A en masse", casLotusEnMasse);
describe("lot L3 — enregistrer les candidats", casEnregistrerLesCandidats);
describe("lot L3 — file quotidienne", casFileQuotidienne);
describe("lot L3 — section publique « Littérature »", casAffichage);
describe("lot L3 — contrôle par échantillon, décisions, retrait", casControle);
describe("lot L3 — bibliographie paginée (lot P, suite 2) et fiches du lot L3", casBibliographiePaginee);
describe("lot N2 — LOTUS par taxon, lectures bloquées", casLotusParTaxon);
