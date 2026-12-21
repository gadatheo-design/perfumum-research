/**
 * Lot N4c : la méthode « nom contenu », ses règles sans base.
 *
 * - un nom se trouve en mots entiers, jamais dans un mot plus long ;
 * - quand deux noms trouvés se chevauchent, seul le plus long reste ;
 * - les noms sortent dans l'ordre où ils apparaissent dans le texte ;
 * - le binôme d'une plante : deux mots (trois pour un hybride « Genre x
 *   espèce ») ; ni le genre seul, ni « sp. » ;
 * - une molécule a au moins 4 lettres ;
 * - au plus 5 propositions par champ, et l'indice dit combien restent ;
 * - le script de deploy/ lance le module construit avec le serveur.
 *
 * Énoncés et noms inventés : aucun texte des notes de Ted.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  METHODE_NOM_CONTENU,
  assezDeLettres,
  binomeDe,
  indexDeNoms,
  indiceNomContenu,
  nomsContenus,
  repartirAuPlafond,
} from "./sources/nomContenu";
import { PROPOSITIONS_PAR_CHAMP } from "./sources/rapprochements";

const molecule = (id: number, nom: string) => ({ type: "Molécule" as const, table: "molecules", id, libelle: nom });

function index(noms: Array<[number, string]>) {
  const ix = indexDeNoms();
  for (const [id, nom] of noms) ix.ajouter(nom, molecule(id, nom));
  return ix;
}

const trouves = (texte: string, noms: Array<[number, string]>) =>
  nomsContenus(texte, index(noms)).map(t => [t.nom, t.cibles.map(c => c.id)]);

describe("lot N4c : un nom contenu dans un champ", () => {
  it("la méthode porte le nom que la page d'administration filtre", () => {
    expect(METHODE_NOM_CONTENU).toBe("nom contenu");
    expect(METHODE_NOM_CONTENU.length).toBeLessThanOrEqual(40); // methode est un varchar(40)
  });

  it("se trouve en mots entiers, accents, casse et ponctuation ignorés", () => {
    expect(trouves("Notes de PINOÏDE, puis de bois.", [[1, "Pinoïde"]])).toEqual([["Pinoïde", [1]]]);
    expect(trouves("des dipinoïdes", [[1, "Pinoïde"]])).toEqual([]);
    expect(trouves("pinoïdes", [[1, "Pinoïde"]])).toEqual([]);
    expect(trouves("le 1,8-zorbinéole", [[1, "1,8-Zorbinéole"]])).toEqual([["1,8-Zorbinéole", [1]]]);
    expect(trouves("", [[1, "Pinoïde"]])).toEqual([]);
    expect(nomsContenus(null, index([[1, "Pinoïde"]]))).toEqual([]);
  });

  it("le nom le plus long l'emporte quand deux noms se chevauchent", () => {
    const noms: Array<[number, string]> = [
      [1, "Zorbalyle"],
      [2, "Acétate de zorbalyle"],
      [3, "Acétate"],
    ];
    expect(trouves("un acétate de zorbalyle très pur", noms)).toEqual([["Acétate de zorbalyle", [2]]]);
    // Ailleurs dans le texte, le nom court se trouve aussi.
    expect(trouves("acétate de zorbalyle, puis zorbalyle seul", noms)).toEqual([
      ["Acétate de zorbalyle", [2]],
      ["Zorbalyle", [1]],
    ]);
  });

  it("rend les noms dans l'ordre du texte, chacun une fois, avec toutes ses fiches", () => {
    const noms: Array<[number, string]> = [
      [1, "Fictivène"],
      [2, "Zorbalyle"],
      [3, "fictivene"], // même nom, une autre fiche : proposées côte à côte
    ];
    expect(trouves("zorbalyle et fictivène, encore zorbalyle", noms)).toEqual([
      ["Zorbalyle", [2]],
      ["Fictivène", [1, 3]],
    ]);
  });

  it("une molécule a au moins 4 lettres", () => {
    expect(assezDeLettres("THC")).toBe(false);
    expect(assezDeLettres("1,8-ab")).toBe(false);
    expect(assezDeLettres("Musc")).toBe(true);
    expect(assezDeLettres("β-ionone")).toBe(true);
  });
});

describe("lot N4c : le binôme d'une plante", () => {
  it("deux mots, l'auteur et le reste coupés", () => {
    expect(binomeDe("Zorbalia fictiva")).toMatchObject({ ecrit: "Zorbalia fictiva", formes: ["zorbalia fictiva"] });
    expect(binomeDe("Zorbalia fictiva L.")?.ecrit).toBe("Zorbalia fictiva");
    expect(binomeDe("Zorbalia fictiva subsp. nana")?.ecrit).toBe("Zorbalia fictiva");
    expect(binomeDe("Zorbalia fictiva 'Nana'")?.ecrit).toBe("Zorbalia fictiva");
    expect(binomeDe("  Zorbalia   uva-ursi ")?.ecrit).toBe("Zorbalia uva-ursi");
  });

  it("un hybride compte trois mots, sous ses deux écritures", () => {
    expect(binomeDe("Mentha x fictiva")).toMatchObject({ ecrit: "Mentha x fictiva" });
    expect(binomeDe("Mentha x fictiva")?.formes.sort()).toEqual(["mentha fictiva", "mentha x fictiva"]);
    expect(binomeDe("Mentha × fictiva")?.formes.sort()).toEqual(["mentha fictiva", "mentha x fictiva"]);
    expect(binomeDe("Citrus ×fictiva")?.ecrit).toBe("Citrus × fictiva");
  });

  it("ni le genre seul, ni « sp. », ni un nom qui n'est pas latin", () => {
    for (const nom of [null, "", "Zorbalia", "Zorbalia sp.", "Zorbalia sp", "Zorbalia spp.", "Zorbalia cf. fictiva", "Zorbalia L.", "Rose de Mai", "Mentha x"]) {
      expect(binomeDe(nom), String(nom)).toBeNull();
    }
  });

  it("un binôme se trouve dans une phrase ; le genre seul n'y trouve rien", () => {
    const ix = indexDeNoms();
    const p = { type: "Taxon" as const, table: "plants", id: 7, libelle: "Zorbalier (Zorbalia fictiva)" };
    for (const forme of binomeDe("Zorbalia fictiva L.")!.formes) ix.ajouter("Zorbalia fictiva", p, forme);
    expect(nomsContenus("Huile de Zorbalia fictiva (Zorbalie).", ix).map(t => t.nom)).toEqual(["Zorbalia fictiva"]);
    expect(nomsContenus("Un Zorbalia indéterminé, Zorbalia sp.", ix)).toEqual([]);
  });
});

describe("lot N4c : au plus 5 propositions par champ", () => {
  it("garde les 5 premières fiches dans l'ordre du texte et compte le reste", () => {
    const noms: Array<[number, string]> = Array.from({ length: 7 }, (_, i) => [i + 1, `Capulène ${i + 1}`] as [number, string]);
    const t = nomsContenus("Capulène 7, Capulène 1, Capulène 2, Capulène 3, Capulène 4, Capulène 5 et Capulène 6", index(noms));
    const { gardees, reste } = repartirAuPlafond(t);
    expect(PROPOSITIONS_PAR_CHAMP).toBe(5);
    expect(gardees.map(g => g.cible.id)).toEqual([7, 1, 2, 3, 4]);
    expect(reste).toBe(2);
  });

  it("une fiche trouvée par deux noms ne compte qu'une fois", () => {
    const ix = indexDeNoms();
    const m = molecule(1, "Zorbalyle");
    ix.ajouter("Zorbalyle", m);
    ix.ajouter("Zorbalyl acetate", m);
    const { gardees, reste } = repartirAuPlafond(nomsContenus("zorbalyle ; zorbalyl acetate", ix));
    expect(gardees.map(g => [g.nom, g.cible.id])).toEqual([["Zorbalyle", 1]]);
    expect(reste).toBe(0);
  });

  it("l'indice : le nom trouvé entre guillemets et le champ, puis ce qui reste", () => {
    expect(indiceNomContenu("Zorbalyle", "sujet", 0)).toBe('"Zorbalyle" dans le sujet');
    expect(indiceNomContenu("Zorbalyle", "objet", 0)).toBe("\"Zorbalyle\" dans l'objet");
    expect(indiceNomContenu("Capulène 1", "objet", 2)).toBe("\"Capulène 1\" dans l'objet ; 2 autre(s) non proposée(s)");
  });
});

describe("lot N4c : le script de deploy/ lance le module construit avec le serveur", () => {
  const script = readFileSync("deploy/nettoyage/n4c-propositions.mjs", "utf8");
  const paquet = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };

  it("deploy/nettoyage/n4c-propositions.mjs charge dist/n4c-propositions.js", () => {
    expect(script).toContain('new URL("../../dist/n4c-propositions.js", import.meta.url)');
  });

  it("la construction du serveur produit dist/n4c-propositions.js", () => {
    expect(paquet.scripts["build:n4c"]).toContain("server/sources/n4cPropositions.ts");
    expect(paquet.scripts["build:n4c"]).toContain("--outfile=dist/n4c-propositions.js");
    expect(paquet.scripts.build).toContain("pnpm build:n4c");
    expect(paquet.scripts["build:standalone"]).toContain("pnpm build:n4c");
  });
});
