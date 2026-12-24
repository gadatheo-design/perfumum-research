/**
 * Lot R4 : la grammaire des figures (shared/dessin/), sans navigateur.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  ECHELLES,
  EXEMPLE_DE_PORTRAIT_POUR_TEST,
  LARGEUR_DE_LA_VIGNETTE,
  TRAITS,
  VARIABLES_DU_DESSIN,
  VARIABLE_D_ECHELLE,
  VALEURS_DU_THEME_CLAIR,
  appliquer,
  apresRetrait,
  convertirCouleur,
  dessinerFrise,
  dessinerPortrait,
  empreinte,
  etatInitial,
  exporterJson,
  exporterSvg,
  lire,
  lireExportJson,
  reafficher,
  resoudreTaille,
  styleDuTrait,
  toutReafficher,
} from "./test-support/dessin";
import { FICHIERS_HERITES } from "./test-support/dessin-heritage";
import { assemblerPortrait } from "../shared/dessin/assembler";

const RACINE = join(__dirname, "..");
const spec = EXEMPLE_DE_PORTRAIT_POUR_TEST;

/** Un SVG bien formé : balises équilibrées, attributs entre guillemets, aucun « < » ni « & » nu dans le texte. */
function bienForme(svg: string): void {
  expect(svg.startsWith("<svg") || svg.startsWith("<?xml")).toBe(true);
  const pile: string[] = [];
  const re = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|<\?xml[^>]*\?>/g;
  let fin = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) {
    const entre = svg.slice(fin, m.index);
    expect(entre, `texte nu avant ${m[0].slice(0, 40)}`).not.toMatch(/[<>]|&(?!(amp|lt|gt|quot|#39);)/);
    fin = re.lastIndex;
    if (m[0].startsWith("<?xml")) continue;
    const [, ferme, nom, , auto] = m;
    if (auto) continue;
    if (ferme) expect(pile.pop(), `fermeture de ${nom}`).toBe(nom);
    else pile.push(nom);
  }
  expect(svg.slice(fin).trim()).toBe("");
  expect(pile).toEqual([]);
}

describe("traits et teintes", () => {
  it("un trait par sigle, comme le brief le fixe", () => {
    expect(TRAITS.V).toMatchObject({ epaisseur: 2.4, tirets: null });
    expect(TRAITS.L).toMatchObject({ epaisseur: 1.1, tirets: null });
    expect(TRAITS.B).toMatchObject({ epaisseur: 1.1, tirets: "4 3" });
    expect(TRAITS.H).toMatchObject({ epaisseur: 1, tirets: "9 4" });
    expect(TRAITS.P).toMatchObject({ epaisseur: 1, tirets: "1.5 3", attenue: true });
    expect(TRAITS.D).toMatchObject({ epaisseur: 1, tirets: "1 3.5", attenue: true });
    expect(TRAITS.N).toMatchObject({ epaisseur: 1.6, tirets: null, action: true });
  });
  it("P et D sont atténués, N prend la couleur d'action, les autres la teinte donnée", () => {
    expect(styleDuTrait("P", "var(--x)")).toContain("stroke-opacity:0.55");
    expect(styleDuTrait("D", "var(--x)")).toContain("stroke-dasharray:1 3.5");
    expect(styleDuTrait("N", "var(--x)")).toContain("stroke:var(--primary)");
    expect(styleDuTrait("V", "var(--x)")).toContain("stroke:var(--x)");
  });
  it("les teintes disent l'échelle, par les variables du thème", () => {
    expect(ECHELLES).toEqual(["moléculaire", "matière", "objet", "corps", "espace"]);
    expect(VARIABLE_D_ECHELLE).toEqual({
      moléculaire: "--foreground",
      matière: "--gamme-civilisations",
      objet: "--gamme-volcanique",
      corps: "--gamme-biolab",
      espace: "--gamme-petrichor",
    });
  });
  it("chaque variable du dessin est définie par le thème clair du site, à la même valeur", () => {
    const css = readFileSync(join(RACINE, "client/src/index.css"), "utf8");
    const racine = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
    for (const v of VARIABLES_DU_DESSIN) {
      const m = new RegExp(`${v}:\\s*([^;]+);`).exec(racine);
      expect(m, `${v} dans :root`).not.toBeNull();
      expect(VALEURS_DU_THEME_CLAIR[v]).toBe(m![1].trim());
    }
  });
  it("l'italique 400 d'Inter est chargée (noms latins)", () => {
    const css = readFileSync(join(RACINE, "client/src/index.css"), "utf8");
    expect(css.split("\n")[0]).toMatch(/family=Inter:ital,wght@[^&']*1,400/);
  });
});

describe("les trois tailles", () => {
  it("chaque taille rend un SVG bien formé", () => {
    for (const t of ["vignette", "figure", "planche", { nom: "figure" as const, largeur: 360 }] as const) bienForme(dessinerPortrait(spec, t));
    bienForme(dessinerFrise(spec, 600));
  });
  it("déterministe : même spécification, même état, même chaîne", () => {
    const e = etatInitial(spec);
    expect(dessinerPortrait(spec, "figure", e)).toBe(dessinerPortrait(structuredClone(spec), "figure", structuredClone(e)));
    expect(dessinerPortrait(spec, "planche", e)).toBe(dessinerPortrait(spec, "planche", e));
  });
  it("la vignette fait 36 pixels et ne contient aucun texte", () => {
    const v = dessinerPortrait(spec, "vignette");
    expect(v).toContain(`width="${LARGEUR_DE_LA_VIGNETTE}"`);
    expect(v).not.toMatch(/<text|<title/);
    // cinq arcs : pleins pour les couronnes avec appui, hachurés sinon (le corps est vide).
    expect((v.match(/data-echelle=/g) ?? []).length).toBe(5);
    expect(v).toContain('data-echelle="corps" data-pleine="0"');
    expect(v).toContain('data-echelle="moléculaire" data-pleine="1"');
  });
  it("la figure ne dépasse pas 720 pixels et n'en fait pas moins de 280", () => {
    expect(resoudreTaille({ nom: "figure", largeur: 2000 }).largeur).toBe(720);
    expect(resoudreTaille({ nom: "figure", largeur: 100 }).largeur).toBe(280);
  });
  it("la planche porte la date de l'instantané et autant de lignes d'annexe que la spécification", () => {
    const p = dessinerPortrait(spec, "planche");
    expect(p).toContain("Instantané du 24.12.2026, 12 h 00 (UTC)");
    expect((p.match(/class="ligne-annexe"/g) ?? []).length).toBe(spec.lignes.length);
  });
  it("la figure dit sa règle de disposition, l'échelle des longueurs, et la lacune d'une couronne vide", () => {
    const f = dessinerPortrait(spec, "figure");
    expect(f).toContain("l&#39;angle ne veut rien dire");
    expect(f).toContain("jamais une teneur");
    expect(f).toContain("Corps — aucune expérience olfactive, aucun descripteur.");
    expect(f).toContain("profil olfactif en prose, sans auteur ni source");
  });
  it("une couche calculée éteinte n'est pas dessinée ; sa mention le dit", () => {
    const f = dessinerPortrait(spec, "figure");
    expect(f).not.toContain('data-marque="recettes_nommant|recette:32"');
    expect(f).toContain("1 recette nomme cette plante dans leur texte (calculé) — couche calculée, éteinte.");
    const allumee = appliquer(spec, etatInitial(spec), { action: "reinclure", cible: { genre: "couche", cle: "recettes_nommant" } });
    expect(dessinerPortrait(spec, "figure", allumee)).toContain('data-marque="recettes_nommant|recette:32"');
  });
  it("le tabac : 919 marques tiennent à 720 pixels sans dépasser le pas minimal, ou se fondent en « et N autres »", () => {
    const molecules = Array.from({ length: 919 }, (_, i) => ({ type: "molécule", id: i + 1, nom: `m${i + 1}`, adresse: null, details: [], dansLaVue: true, lignes: [{ table: "plant_molecules", ligne: `1-${i + 1}`, provenance: "B" as const, temoin: null }] }));
    const gros = assemblerPortrait({
      instantane: "2026-12-24T00:00:00Z",
      centre: { type: "plante", id: 2, nom: "Tabac d'essai", nomLatin: null, nature: "espèce", adresse: "/plantes/2" },
      articles: new Map(),
      couronnes: ECHELLES.map(e => ({ echelle: e, libelle: e, voile: [], groupes: e === "moléculaire" ? [{ cle: "contient:sortant:molécule", libelle: "M", regle: "", absence: "aucune molécule", genre: "marques" as const, marques: molecules }] : [] })),
      traites: [],
      regles: { convention: "essai", disposition: "", couchesCalculees: [] },
    });
    const large = dessinerPortrait(gros, "figure");
    expect((large.match(/data-marque=/g) ?? []).length).toBe(919);
    expect(large).not.toContain("data-autres=");
    const etroit = dessinerPortrait(gros, { nom: "figure", largeur: 300 });
    const dessinees = (etroit.match(/data-marque=/g) ?? []).length;
    expect(dessinees).toBeLessThan(919);
    expect(etroit).toContain(`et ${919 - dessinees} autres`);
  });
});

describe("les commandes", () => {
  const e0 = etatInitial(spec);
  const comptes = (e: typeof e0) => {
    const l = lire(spec, e);
    return { avecAppui: l.avecAppui, sansAppui: l.sansAppui, parCouronne: l.couronnes.map(c => c.avecAppui) };
  };
  it("masquer ne change aucun compte", () => {
    let e = appliquer(spec, e0, { action: "masquer", cible: { genre: "marque", cle: "contient:sortant:molécule|molécule:11" } });
    e = appliquer(spec, e, { action: "masquer", cible: { genre: "groupe", cle: "terroirs" } });
    e = appliquer(spec, e, { action: "masquer", cible: { genre: "temoin", id: 901 } });
    expect(comptes(e)).toEqual(comptes(e0));
    expect(lire(spec, e).masquees).toBe(2);
    expect(dessinerPortrait(spec, "figure", e)).not.toContain('data-marque="contient:sortant:molécule|molécule:11"');
    expect(empreinte(lire(spec, e))).toBe(empreinte(lire(spec, e0)));
  });
  it("exclure un témoin retire ses lignes, et seulement elles", () => {
    const e = appliquer(spec, e0, { action: "exclure", cible: { genre: "temoin", id: 901 } });
    const avant = lire(spec, e0);
    const apres = lire(spec, e);
    const m = (l: typeof avant, cle: string) => l.couronnes[0].groupes[0].marques.find(x => x.marque.cle === cle)!;
    // inventol : V (901) perdu, reste L (902, 903) et B.
    expect(m(avant, "contient:sortant:molécule|molécule:11").sigle).toBe("V");
    expect(m(apres, "contient:sortant:molécule|molécule:11").sigle).toBe("L");
    expect(m(apres, "contient:sortant:molécule|molécule:11").temoins).toEqual([902, 903]);
    // imaginène : reste sa ligne B.
    expect(m(apres, "contient:sortant:molécule|molécule:13").actives.map(l => l.provenance)).toEqual(["B"]);
    // les lignes retirées sont exactement celles du témoin 901.
    const retirees = avant.couronnes.flatMap(c => c.groupes.flatMap(g => g.marques.flatMap(x => x.actives))).filter(l => !apres.couronnes.flatMap(c => c.groupes.flatMap(g => g.marques.flatMap(x => x.actives))).includes(l));
    expect(retirees.every(l => l.temoin === 901)).toBe(true);
    expect(retirees.length).toBe(spec.lignes.filter(l => l.temoin === 901).length);
  });
  it("exclure un sigle : une marque qui n'a plus de ligne devient sans appui et sort des totaux", () => {
    const e = appliquer(spec, e0, { action: "exclure", cible: { genre: "sigle", sigle: "H" } });
    const l = lire(spec, e);
    expect(l.avecAppui).toBe(lire(spec, e0).avecAppui - 1);
    expect(l.sansAppui).toBe(1);
    expect(dessinerPortrait(spec, "figure", e)).toContain('data-marque="contient:sortant:molécule|molécule:16" data-sans-appui="1"');
    // le témoin qui ne tenait qu'à un lien H n'est plus actif.
    expect(l.temoins.find(t => t.temoin.id === 904)!.actif).toBe(false);
  });
  it("après retrait : par couronne, avant → après, et ce qui reste à chaque marque touchée", () => {
    const e = appliquer(spec, e0, { action: "exclure", cible: { genre: "temoin", id: 901 } });
    const r = apresRetrait(spec, lire(spec, e0), lire(spec, e));
    expect(r.phrase).toBe("Retirer une source ne change aucune liste ; il change ce que cette page peut encore affirmer.");
    const imag = r.touchees.find(t => t.marque.id === 13)!;
    expect(imag.ligneB).toEqual({ source: "LOTUS (Wikidata)", lotus: true });
    expect(imag.phrase).toContain("même provenance que les lignes lues, pas un appui indépendant");
  });
  it("réafficher rend l'empreinte d'avant la commande ; tout réafficher vide l'historique", () => {
    const e1 = appliquer(spec, e0, { action: "exclure", cible: { genre: "temoin", id: 902 } });
    expect(empreinte(lire(spec, e1))).not.toBe(empreinte(lire(spec, e0)));
    const e2 = appliquer(spec, e1, { action: "masquer", cible: { genre: "marque", cle: "terroirs|terroir:51" } });
    const r1 = reafficher(spec, e2);
    expect(r1.identique).toBe(true);
    const r2 = reafficher(spec, r1.etat);
    expect(r2.identique).toBe(true);
    expect(r2.etat).toEqual(e0);
    expect(empreinte(lire(spec, r2.etat))).toBe(empreinte(lire(spec, e0)));
    expect(reafficher(spec, r2.etat).identique).toBeNull();
    expect(toutReafficher(spec)).toEqual(e0);
    expect(toutReafficher(spec).historique).toEqual([]);
  });
  it("une commande qui ne change rien n'entre pas dans l'historique ; une commande invalide est refusée", () => {
    const e = appliquer(spec, e0, { action: "reinclure", cible: { genre: "temoin", id: 901 } });
    expect(e).toBe(e0);
    expect(appliquer(spec, e0, { action: "exclure", cible: { genre: "marque", cle: "x" } })).toBe(e0);
  });
});

describe("les exports", () => {
  it("exporterSvg ne laisse aucun « var( » et convertit les couleurs du thème", () => {
    for (const t of ["vignette", "figure", "planche"] as const) {
      const svg = exporterSvg(dessinerPortrait(spec, t), { "--foreground": "oklch(0.93 0.005 270)", "--border": "oklch(1 0 0 / 12%)" });
      expect(svg).not.toContain("var(");
      expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    }
    expect(convertirCouleur("oklch(1 0 0)")).toBe("#ffffff");
    expect(convertirCouleur("oklch(0 0 0)")).toBe("#000000");
    expect(convertirCouleur("oklch(0.55 0.18 270)")).toMatch(/^#[0-9a-f]{6}$/);
    expect(convertirCouleur("oklch(1 0 0 / 12%)")).toBe("rgba(255, 255, 255, 0.12)");
    expect(convertirCouleur("#123456")).toBe("#123456");
  });
  it("un JSON exporté, redonné à dessinerPortrait, redessine la même figure", () => {
    let e = appliquer(spec, etatInitial(spec), { action: "exclure", cible: { genre: "temoin", id: 903 } });
    e = appliquer(spec, e, { action: "masquer", cible: { genre: "groupe", cle: "fils_narratifs" } });
    const relu = lireExportJson(exporterJson(spec, e));
    for (const t of ["figure", "planche", "vignette"] as const) expect(dessinerPortrait(relu.spec, t, relu.etat)).toBe(dessinerPortrait(spec, t, e));
    expect(() => lireExportJson('{"format":"autre"}')).toThrow();
  });
});

describe("aucune figure n'écrit une couleur, un trait ou une taille hors de shared/dessin/", () => {
  const MOTIF = /stroke-dasharray|strokeDasharray|\bfill=|font-size|fontSize/;
  const lister = (dossier: string): string[] =>
    readdirSync(join(RACINE, dossier)).flatMap(nom => {
      const chemin = join(dossier, nom);
      if (statSync(join(RACINE, chemin)).isDirectory()) return nom === "node_modules" ? [] : lister(chemin);
      return /\.(ts|tsx)$/.test(nom) ? [chemin] : [];
    });
  const fichiers = ["client/src", "shared", "server"].flatMap(lister).map(f => relative(RACINE, join(RACINE, f)).replace(/\\/g, "/"));
  const permis = (f: string) => f.startsWith("shared/dessin/") || f.endsWith(".test.ts") || f.startsWith("server/test-support/");
  const ecrivent = fichiers.filter(f => !permis(f) && MOTIF.test(readFileSync(join(RACINE, f), "utf8")));

  it("aucun fichier nouveau (la liste des fichiers hérités ne fait que rétrécir)", () => {
    expect(ecrivent.filter(f => !FICHIERS_HERITES.includes(f))).toEqual([]);
  });
  it("chaque fichier hérité en écrit encore (sinon, le retirer de la liste)", () => {
    expect(FICHIERS_HERITES.filter(f => !ecrivent.includes(f))).toEqual([]);
  });
  it("les fichiers du lot R4 n'en écrivent pas", () => {
    for (const f of ["client/src/components/PortraitCinqEchelles.tsx", "client/src/pages/LireUneFigure.tsx"]) expect(fichiers.includes(f) ? ecrivent.includes(f) : false, f).toBe(false);
  });
});
