/**
 * Lot L3, 14.12 : les plantes en erreur d'une lecture de LOTUS.
 *
 * Sur les 11 premières plantes lues en production, 2 étaient en erreur. Le serveur relit une
 * plante en erreur quand la lecture reprend, mais la page n'offrait « Reprendre » qu'à une
 * lecture pas finie : une lecture finie avec des erreurs n'avait aucun bouton. Ici :
 * - la sorte de chaque erreur, d'après le message de server/utils/sparql.ts ;
 * - les boutons qu'une lecture affiche selon son état.
 * Les cas sur base (la relecture elle-même) sont dans server/litterature-lotus.cas.ts.
 */
import { describe, expect, it } from "vitest";
import { actionsDeLaLecture, sorteDErreurLotus } from "../shared/lectureLotus";

describe("sorte d'une erreur de lecture de LOTUS", () => {
  it.each([
    ["Wikidata SPARQL timed out after 25000ms (3 attempts)", "délai"],
    ["Wikidata SPARQL rate limited (HTTP 429) after 3 attempts", "débit"],
    ["Wikidata SPARQL rate limited (HTTP 503) after 3 attempts", "débit"],
    ["SPARQL HTTP 500: Internal Server Error", "serveur"],
    ["SPARQL HTTP 502: Bad Gateway", "serveur"],
    ["SPARQL HTTP 504: Gateway Timeout", "serveur"],
    ["Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON", "illisible"],
    ["Unexpected end of JSON input", "illisible"],
    // Lot L4 : les messages relevés sur la lecture 1 (copie du 14.12).
    ["Expected property name or '}' in JSON at position 237547", "illisible"],
    ["terminated", "réseau"],
    ["Wikidata SPARQL timed out after 55000ms (2 attempts) — LOTUS Q26726 : page 0–125 redécoupée jusqu'à 125 lignes, 6 requêtes", "délai"],
    ["fetch failed", "réseau"],
    ["getaddrinfo ENOTFOUND query.wikidata.org", "réseau"],
    ["read ECONNRESET", "réseau"],
    ["SPARQL HTTP 400: Bad Request", "autre"],
    ["", "autre"],
  ])("%s → %s", (message, sorte) => {
    expect(sorteDErreurLotus(message)).toBe(sorte);
  });

  it("une valeur absente est « autre »", () => {
    expect(sorteDErreurLotus(null)).toBe("autre");
    expect(sorteDErreurLotus(undefined)).toBe("autre");
  });
});

describe("boutons d'une lecture de LOTUS", () => {
  it("une lecture finie avec des erreurs offre « Relire les plantes en erreur », pas « Reprendre »", () => {
    expect(actionsDeLaLecture({ etat: "fini", erreurs: 2, tourne: false })).toEqual({ reprendre: false, relireErreurs: true, abandonner: false });
  });

  it("une lecture finie sans erreur n'offre rien", () => {
    expect(actionsDeLaLecture({ etat: "fini", erreurs: 0, tourne: false })).toEqual({ reprendre: false, relireErreurs: false, abandonner: false });
  });

  it("une lecture interrompue offre « Reprendre », qui relit aussi ses plantes en erreur, et « Abandonner » (lot N2)", () => {
    expect(actionsDeLaLecture({ etat: "interrompu", erreurs: 3, tourne: false })).toEqual({ reprendre: true, relireErreurs: false, abandonner: true });
  });

  it("une lecture qui tourne n'offre rien", () => {
    expect(actionsDeLaLecture({ etat: "en cours", erreurs: 1, tourne: true })).toEqual({ reprendre: false, relireErreurs: false, abandonner: false });
    expect(actionsDeLaLecture({ etat: "fini", erreurs: 1, tourne: true })).toEqual({ reprendre: false, relireErreurs: false, abandonner: false });
  });

  it("une lecture « en cours » que le service ne fait plus tourner (redémarrage) offre « Reprendre »", () => {
    expect(actionsDeLaLecture({ etat: "en cours", erreurs: 0, tourne: false })).toEqual({ reprendre: true, relireErreurs: false, abandonner: true });
  });

  it("une lecture abandonnée n'offre plus rien (lot N2)", () => {
    expect(actionsDeLaLecture({ etat: "abandonné", erreurs: 2, tourne: false })).toEqual({ reprendre: false, relireErreurs: false, abandonner: false });
  });
});
