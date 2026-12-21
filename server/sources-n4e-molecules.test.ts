/**
 * Lot N4e : la méthode « nom contenu », côté Molécule, des noms entiers. Sans base.
 *
 * - un nom de molécule ne se trouve qu'en mots chimiques entiers : tirets,
 *   parenthèses, crochets et virgules à l'intérieur d'un mot en font partie ;
 *   le texte se coupe aux espaces, aux apostrophes et aux barres obliques ; un
 *   mot perd la ponctuation de liste qui l'entoure et les parenthèses qui
 *   l'enveloppent tout entier ;
 * - des descripteurs en tête (stéréo, puis une lettre grecque) s'enlèvent avant
 *   la comparaison ; α = alpha, β = beta, γ = gamma, δ = delta ;
 * - la lettre grecque fait partie du nom ; un texte « β-X » ne vise une fiche
 *   « X » que si aucune fiche « β-X » n'existe ;
 * - une fiche à descripteur stéréo n'est visée que si le texte porte le même ;
 *   à la même place, la fiche la plus précise l'emporte ;
 * - ni un dérivé (« X acetate »), ni un isomère nommé par une lettre (« X B »),
 *   ni un nom précédé d'un substituant écrit à part (« …oyl X ») ;
 * - les binômes et les lieux-périodes ne changent pas ;
 * - le script du générateur du lot L2 lance le module construit avec le serveur.
 *
 * Noms inventés (« Zorbalyle », « Fictivène »…) : aucun texte des notes de Ted.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  RAISONS_HORS_REGLE,
  chercherMolecules,
  indexDeMolecules,
  indexDeNoms,
  moleculesContenues,
  motsChimiques,
  nomsContenus,
} from "./sources/nomContenu";

const molecule = (id: number, nom: string) => ({ type: "Molécule" as const, table: "molecules", id, libelle: nom });

function index(noms: Array<[number, string]>) {
  const ix = indexDeMolecules();
  for (const [id, nom] of noms) ix.ajouter(nom, molecule(id, nom));
  return ix;
}

/** Les fiches trouvées dans un texte, dans l'ordre. */
const ids = (texte: string, noms: Array<[number, string]>) => moleculesContenues(texte, index(noms)).flatMap(t => t.cibles.map(c => c.id));

describe("lot N4e : des mots chimiques entiers", () => {
  it("le texte se coupe aux espaces, aux apostrophes et aux barres obliques ; la ponctuation qui entoure un mot tombe", () => {
    expect(motsChimiques("l’acétate de zorbalyle, (fictivène) ; sucres/zorbaline…").map(m => m.mot)).toEqual([
      "l",
      "acétate",
      "de",
      "zorbalyle",
      "fictivène",
      "sucres",
      "zorbaline",
    ]);
    // Tirets, parenthèses, crochets et virgules à l'intérieur d'un mot en font partie.
    expect(motsChimiques("le 4-hydroxy-2,5-diméthylzorbane-3(2H)-one et l'α-[diméthyl(thexyl)silyl]zorbalal.").map(m => m.mot)).toEqual([
      "le",
      "4-hydroxy-2,5-diméthylzorbane-3(2H)-one",
      "et",
      "l",
      "α-[diméthyl(thexyl)silyl]zorbalal",
    ]);
    // Une parenthèse qui enveloppe une suite de mots tombe aussi.
    expect(motsChimiques("(zorbalyle et fictivène)").map(m => m.mot)).toEqual(["zorbalyle", "et", "fictivène"]);
  });

  it("un nom pris dans un nom chimique plus long ne se trouve pas", () => {
    expect(ids("du 2-(méthylamino)zorbaldéhyde", [[1, "Zorbaldéhyde"]])).toEqual([]);
    expect(ids("(R)-N-(2-méthylbutyl)fictidine", [[1, "Fictidine"]])).toEqual([]);
    expect(ids("α-[diméthyl(thexyl)silyl]zorbalal", [[1, "Zorbalal"]])).toEqual([]);
    expect(ids("4-hydroxy-2,5-diméthylzorbane-3(2H)-one", [[1, "2,5-Diméthylzorbane"]])).toEqual([]);
  });

  it("un nom entier se trouve, entouré de ponctuation, entre parenthèses ou après une apostrophe", () => {
    for (const texte of ["du zorbaldéhyde", "Zorbaldéhyde.", "(zorbaldéhyde)", "zorbaldéhyde…", "« zorbaldéhyde »", "l’zorbaldéhyde", "sucres/zorbaldéhyde"]) {
      expect(ids(texte, [[1, "Zorbaldéhyde"]]), texte).toEqual([1]);
    }
    expect(ids("sucres/zorbaline", [[1, "Zorbaline"]])).toEqual([1]);
    expect(ids("le 1,8-zorbinéole", [[1, "1,8-Zorbinéole"]])).toEqual([1]);
  });

  it("le nom le plus long l'emporte, après une apostrophe aussi", () => {
    const noms: Array<[number, string]> = [
      [1, "Zorbalyle"],
      [2, "Acétate de zorbalyle"],
    ];
    expect(ids("l’acétate de zorbalyle", noms)).toEqual([2]);
    expect(ids("l'acétate de zorbalyle, puis zorbalyle seul", noms)).toEqual([2, 1]);
  });
});

describe("lot N4e : substituants, dérivés et isomères", () => {
  it("un nom précédé d'un mot en « yl », « yle » ou « oyl », sans ponctuation de liste ni conjonction, n'est pas proposé", () => {
    const noms: Array<[number, string]> = [
      [1, "Zorbose"],
      [2, "Dicapulyle"],
    ];
    expect(ids("3,6′-dicapuloyl zorbose", noms)).toEqual([]);
    expect(ids("un dicapulyle zorbose", noms)).toEqual([2]);
    expect(ids("dicapulyle, zorbose et fictine", noms)).toEqual([2, 1]);
    expect(ids("dicapuloyl et zorbose", noms)).toEqual([1]);
    expect(ids("dicapuloyl ; zorbose", noms)).toEqual([1]);
  });

  it("un nom suivi d'un mot de dérivé, ou d'une lettre majuscule seule, n'est pas proposé", () => {
    const noms: Array<[number, string]> = [
      [1, "Zorbalyle"],
      [2, "Zorbal"],
      [3, "Acétate de zorbalyle"],
    ];
    for (const texte of ["Zorbalyle acetate", "zorbalyle acétate", "Zorbalyle oxide", "zorbalyle oxyde", "zorbalyle époxyde", "zorbalyle ester", "zorbalyle glucoside", "Zorbal B", "zorbal A"]) {
      expect(ids(texte, noms), texte).toEqual([]);
    }
    // Une ponctuation de liste sépare deux éléments : rien n'est un dérivé.
    expect(ids("zorbalyle, acétate et zorbal ; B", noms)).toEqual([1, 2]);
    expect(ids("l’acétate de zorbalyle", noms)).toEqual([3]);
    // Un isomère qui a sa fiche se trouve par son nom entier.
    expect(ids("Zorbal B", [...noms, [4, "Zorbal B"]])).toEqual([4]);
  });

  it("dit pourquoi un nom trouvé est écarté", () => {
    const ix = index([
      [1, "Zorbalyle"],
      [2, "Zorbal"],
      [3, "Zorbose"],
    ]);
    const raisons = (texte: string) => chercherMolecules(texte, ix).ecartes.map(e => [e.cible.id, e.raison]);
    expect(raisons("Zorbalyle acetate")).toEqual([[1, RAISONS_HORS_REGLE.derive]]);
    expect(raisons("Zorbal B")).toEqual([[2, RAISONS_HORS_REGLE.isomere]]);
    expect(raisons("3,6′-dicapuloyl zorbose")).toEqual([[3, RAISONS_HORS_REGLE.substituant]]);
  });
});

describe("lot N4e : descripteurs stéréo et lettres grecques", () => {
  const fictivenes: Array<[number, string]> = [
    [1, "Fictivène"],
    [2, "(+)-fictivene"],
    [3, "(−)-fictivene"],
  ];

  it("une fiche à descripteur n'est visée que si le texte porte le même ; sinon, la fiche sans descripteur", () => {
    expect(ids("D-Fictivène", fictivenes)).toEqual([1]);
    expect(ids("fictivène", fictivenes)).toEqual([1]);
    expect(ids("(−)-fictivene", fictivenes)).toEqual([3]);
    expect(ids("(-)-fictivène", fictivenes)).toEqual([3]);
    expect(ids("(+)-fictivène", fictivenes)).toEqual([2]);
    expect(ids("(±)-fictivène", fictivenes)).toEqual([1]);
    expect(ids("trans-zorbinol", [[1, "Zorbinol"], [2, "cis-Zorbinol"]])).toEqual([1]);
    expect(ids("(3Z,6E)-zorbinol", [[1, "Zorbinol"], [2, "(3Z,6E)-Zorbinol"]])).toEqual([2]);
  });

  it("les écritures courantes d'un descripteur : d = D, l = L, DL, et R, S, E, Z sans parenthèses", () => {
    expect(ids("d-zorbinol", [[1, "Zorbinol"], [2, "D-Zorbinol"]])).toEqual([2]);
    expect(ids("DL-zorbinol", [[1, "Zorbinol"], [2, "D-Zorbinol"]])).toEqual([1]);
    expect(ids("R-zorbinol", [[1, "Zorbinol"], [2, "(R)-Zorbinol"], [3, "(S)-Zorbinol"]])).toEqual([2]);
    expect(ids("E-β-zorbinène", [[1, "(E)-β-Zorbinène"], [2, "β-Zorbinène"]])).toEqual([1]);
    // Une minuscule seule n'est pas un descripteur : « s-zorbinol » est un autre mot.
    expect(ids("s-zorbinol", [[1, "Zorbinol"]])).toEqual([]);
  });

  it("dit pourquoi une fiche à descripteur n'est pas visée", () => {
    const ix = index(fictivenes);
    const raisons = (texte: string) =>
      chercherMolecules(texte, ix)
        .ecartes.map(e => [e.cible.id, e.raison])
        .sort((a, b) => Number(a[0]) - Number(b[0]));
    expect(raisons("D-Fictivène")).toEqual([
      [2, RAISONS_HORS_REGLE.descripteurDifferent],
      [3, RAISONS_HORS_REGLE.descripteurDifferent],
    ]);
    expect(raisons("α-fictivène")).toEqual([
      [2, RAISONS_HORS_REGLE.descripteurAbsent],
      [3, RAISONS_HORS_REGLE.descripteurAbsent],
    ]);
    expect(raisons("(−)-fictivene")).toEqual([
      [1, RAISONS_HORS_REGLE.plusPrecise],
      [2, RAISONS_HORS_REGLE.descripteurDifferent],
    ]);
  });

  it("la lettre grecque fait partie du nom ; « β-X » vise « X » seulement si aucune fiche « β-X » n'existe", () => {
    expect(ids("β-Capulène", [[1, "α-Capulène"], [2, "β-Capulène"], [3, "Capulène"]])).toEqual([2]);
    expect(ids("β-Capulène", [[1, "α-Capulène"], [3, "Capulène"]])).toEqual([3]);
    expect(ids("β-Capulène", [[1, "α-Capulène"]])).toEqual([]);
    expect(ids("capulène", [[1, "α-Capulène"], [2, "β-Capulène"], [3, "Capulène"]])).toEqual([3]);
    expect(ids("capulène", [[1, "α-Capulène"], [2, "β-Capulène"]])).toEqual([]);
  });

  it("α = alpha, β = beta, γ = gamma, δ = delta, dans le texte comme dans les noms ; « X β » vaut « β-X »", () => {
    expect(ids("alpha-pinoïde", [[1, "α-Pinoïde"]])).toEqual([1]);
    expect(ids("α-pinoïde", [[1, "alpha-Pinoïde"]])).toEqual([1]);
    expect(ids("β-pinoïde", [[1, "beta-Pinoïde"]])).toEqual([1]);
    expect(ids("Gamma-pinoïde", [[1, "γ-Pinoïde"]])).toEqual([1]);
    expect(ids("δ-pinoïde", [[1, "delta-pinoïde"]])).toEqual([1]);
    expect(ids("β-pinoïde", [[1, "Pinoïde β"]])).toEqual([1]);
    expect(ids("β pinoïde", [[1, "β-Pinoïde"]])).toEqual([1]);
    expect(ids("(E)-β-zorbinène", [[1, "(E)-beta-Zorbinène"], [2, "β-Zorbinène"], [3, "α-Zorbinène"]])).toEqual([1]);
    expect(ids("alpha-pinoïde", [[1, "β-Pinoïde"]])).toEqual([]);
  });
});

describe("lot N4e : binômes et lieux-périodes ne changent pas", () => {
  it("l'index des noms garde sa règle (mots normalisés)", () => {
    const ix = indexDeNoms();
    ix.ajouter("Zorbalie", { type: "Lieu-période", table: "lieux_periodes", id: 1, libelle: "Zorbalie" });
    expect(nomsContenus("en Haute-Zorbalie", ix).map(t => t.nom)).toEqual(["Zorbalie"]);
  });
});

describe("lot N4e : le script du générateur du lot L2 lance le module construit avec le serveur", () => {
  const script = readFileSync("deploy/nettoyage/n4e-rapprochements.mjs", "utf8");
  const paquet = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };

  it("deploy/nettoyage/n4e-rapprochements.mjs charge dist/n4e-rapprochements.js", () => {
    expect(script).toContain('new URL("../../dist/n4e-rapprochements.js", import.meta.url)');
  });

  it("la construction du serveur produit dist/n4e-rapprochements.js", () => {
    expect(paquet.scripts["build:n4e"]).toContain("server/sources/n4eRapprochements.ts");
    expect(paquet.scripts["build:n4e"]).toContain("--outfile=dist/n4e-rapprochements.js");
    expect(paquet.scripts.build).toContain("pnpm build:n4e");
    expect(paquet.scripts["build:standalone"]).toContain("pnpm build:n4e");
  });
});
