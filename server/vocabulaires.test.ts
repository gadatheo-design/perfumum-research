/**
 * Essai SKOS : le lecteur de Turtle, l'index, les règles, les décisions et la porte, sur des fichiers
 * inventés ; puis, quand la sélection réelle est sur la machine (`VOCABULAIRES_REELS=<dossier>`, ou
 * data/vocabulaires/aa586b1), les comptes et les points de contrôle du 29.12. Sans elle, ce second bloc est ignoré.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import manifeste from "../deploy/vocabulaires/manifeste.json";
import { ecrireSelection, lireSelection, selectionDArrivee, selectionParDefaut } from "../shared/exploration";
import { avancer, comparerLIdentite, lireChemin, lireRapprochement, regleDe, type Regle } from "../shared/vocabulaires";
import { texteDuBandeau } from "./_core/lectureSeule";
import { lireLesRapprochements, lireLesLiensSuspendus, ouvrirLEssai, ouvrirLeDossier } from "./vocabulaires";
import { comparerLesVersions } from "./vocabulaires/comparer";
import { lireTurtle } from "./vocabulaires/turtle";
import { CONFLIT, DECISIONS, FICHIERS, URI, ecrireLesVocabulaires } from "./test-support/vocabulaires-essai";

const essai = ecrireLesVocabulaires();
const index = ouvrirLeDossier(essai.dossier, [CONFLIT]);
afterAll(() => essai.retirer());

describe("lire du Turtle", () => {
  it("lit préfixes, langues, listes, chaînes longues, et garde la ligne de chaque objet", () => {
    const { triplets } = lireTurtle('@prefix p: <http://x/> .\np:a a p:C ;\n  p:nom "é\\"\\u00e9"@FR-ca,\n    """deux\nlignes""" ;\n  p:n 12 ; p:b <http://y/(>, p:c.d .\n');
    expect(triplets.map(t => [t.o, t.ligne])).toEqual([["http://x/C", 2], [{ valeur: 'é"é', langue: "fr-ca" }, 3], [{ valeur: "deux\nlignes", langue: null }, 4], [{ valeur: "12", langue: null }, 6], ["http://y/(", 6], ["http://x/c.d", 6]]);
  });
  it("refuse ce qu'il ne sait pas lire, avec la ligne", () => {
    for (const [t, motif] of [["\n<< <http://a> <http://b> <http://c> >> <http://d> 1 .", /ligne 2/], ["p:a p:b p:c .", /préfixe/], ["<http://a> <http://b> [ ] .", /ligne 1/], ["<http://a> <http://b> 1", /fin du fichier/]] as const) expect(() => lireTurtle(t)).toThrow(motif);
  });
});

describe("l'index", () => {
  it("désigne par URI complète : un même numéro final reste deux concepts", () => {
    expect(index.lire("choses:29")).toMatchObject({ uri: `${URI.chose}29`, libelle: { texte: "Brûleur", repli: false }, parents: ["Contenant"], memeNumero: [{ uri: `${URI.geste}29`, libelle: { texte: "Parfumer" } }] });
    expect(index.lire("choses:9999")).toBeNull();
  });
  it("dit la langue de repli", () => expect(index.lire("choses:396")!.libelle).toMatchObject({ langue: "en", repli: true }));
  it("garde une cible absente, non résolue", () => expect(index.lire("gestes:29")!.liens).toMatchObject([{ uri: "http://essai.invalid/voc/ancien/405", concept: null }]));
  it("garde un renvoi contredit, suspendu, et n'en tire pas d'identifiant", () => {
    const c = index.lire("choses:396")!;
    expect(c.liens).toMatchObject([{ uri: CONFLIT.cible, suspension: { motif: CONFLIT.motif } }]);
    expect(c.identifiants.qid).toBeNull();
    expect(c.definitions[0].texte).toBe("Un bois inventé");
  });
  it("refuse un fichier dont l'empreinte a changé, et ouvre les autres", () => {
    const x = ecrireLesVocabulaires();
    fs.appendFileSync(path.join(x.dossier, "gestes.ttl"), "\n");
    fs.rmSync(path.join(x.dossier, "corps.ttl"));
    const i = ouvrirLeDossier(x.dossier);
    x.retirer();
    expect([i.ouverts.length, i.refus]).toEqual([2, ["gestes.ttl : l'empreinte n'est pas celle du manifeste", "corps.ttl : fichier absent"]]);
  });
});

describe("le parcours d'un odorant à l'autre", () => {
  it("lit le premier lien à rebours, avec le sens d'origine, son fichier et sa ligne", () => {
    const lien = index.lire("corps:38")!.liens.find(l => l.concept?.ref === "nez:aro_voile")!;
    expect(lien).toMatchObject({ sens: "entrant", verbe: "skos:related", provenance: { fichier: "nez.ttl" } });
    const ligne = FICHIERS["nez.ttl"].split("\n")[lien.provenance.ligne - 1];
    expect(ligne).toContain("nez:aro_voile a skos:Concept");
    expect(lien.aussi!.ligne).not.toBe(lien.provenance.ligne);
    expect(index.lire("nez:aro_voile")!.liens.filter(l => l.verbe === "skos:related").map(l => [l.sens, l.concept?.ref])).toEqual([["sortant", "corps:38"], ["sortant", "corps:39"]]);
  });
  it("garde le mot d'une catégorie à l'autre : conservés, apparus, quittés", () => {
    const p = index.passer("nez:aro_voile", "nez:min_voile")!;
    expect(p.mot).toBe("voile");
    expect([p.voisins.conserves, p.voisins.apparus.map(v => v.ref), p.voisins.quittes.map(v => v.ref)]).toEqual([[], ["corps:109"], ["corps:38", "corps:39"]]);
    expect(p.mots).toEqual({ conserves: ["miel"], apparus: [], quittes: [] });
    expect(index.passer("nez:aro_voile", "nez:mai_voile")!.voisins.conserves.map(v => v.ref)).toEqual(["corps:39"]);
    expect(index.passer("nez:aro_voile", "nez:aro_miel")!.mot).toBeNull();
  });
  it("met le même mot côte à côte, sans réunir les identifiants", () => {
    expect(index.lire("nez:aro_voile")!.memeMot.map(m => [m.uri, m.regle])).toEqual([[`${URI.chose}269`, "forme entière, casse ignorée"], [`${URI.nez}min_voile`, "chaîne identique"], [`${URI.nez}mai_voile`, "chaîne identique"]]);
  });
  it("l'identité demande un identifiant : le nom ne suffit pas, un désaccord l'emporte", () => {
    const source = { cas: "990-38-1", qid: "Q990038" };
    expect(comparerLIdentite({ cas: " 990-38-1 ", qid: null }, source).etat).toBe("vérifiée");
    expect(comparerLIdentite({ cas: null, qid: "http://www.wikidata.org/entity/Q990038" }, source).etat).toBe("vérifiée");
    expect(comparerLIdentite({ cas: "990-38-1", qid: "Q1" }, source).etat).toBe("contredite");
    expect(comparerLIdentite({ cas: null, qid: null }, source).etat).toBe("nom seulement");
    expect(index.odorantsDe({ cas: null, qid: null, noms: ["Fictacol"] }).map(o => o.concept.ref)).toEqual(["corps:38"]);
    expect(index.odorantsDe({ cas: null, qid: null, noms: ["fict"] })).toEqual([]);
  });
});

describe("chercher des lettres", () => {
  it("nomme la règle la plus stricte", () => {
    const attendu: Array<[string, string, Regle | null, string[]?]> = [
      ["Oud", "Oud", "chaîne identique"],
      ["Oud", "oud", "forme entière, casse ignorée"],
      ["e\u0301te\u0301", "ÉTÉ", "forme entière, casse ignorée"],
      ["Poudre", "poudré", "forme entière, casse et accents ignorés"],
      ["Poudrier", "oud", "fragment"],
      ["Chen Xiang", "沉香", "translittération", ["chén xiāng"]],
      ["Chen Xiang bois", "沉香", null, ["chén xiāng"]],
      ["Oud", "عود", null],
    ];
    for (const [libelle, q, regle, t] of attendu) expect(regleDe(libelle, q, t), `${libelle} / ${q}`).toBe(regle);
  });
  it("cherche dans toutes les langues, jamais dans le fichier des renvois", () => {
    expect(index.chercher("oudil").regles).toMatchObject([{ regle: "forme entière, casse ignorée", total: 1, concepts: [{ libelleTrouve: { langue: "en" } }] }]);
    expect(index.chercher("fictacol").regles).toEqual([]);
  });
});

describe("les décisions", () => {
  it("garde une mention sans cible, refuse une glose écrite en closeMatch", () => {
    const { lus, refus } = lireLesRapprochements(JSON.stringify(DECISIONS));
    expect(lus.map(r => [r.id, r.cible === null])).toEqual([["E-1", false], ["E-2", true]]);
    expect(refus).toEqual(["E-3 : skos:closeMatch est symétrique, et le sens écrit ne l'est pas"]);
  });
  it("refuse ce qui manque", () => {
    const d = DECISIONS.decisions[0];
    for (const [x, motif] of [[{ ...d, motif: "" }, /motif/], [{ ...d, statut: "vrai" }, /statut/], [{ ...d, revision: null }, /révision/], [{ ...d, cible: null }, /sans cible/], [{ ...d, lien: "skos:exactMatch" }, /symétrique/], [null, /identifiant/]] as const) expect((lireRapprochement(x) as { refus: string }).refus).toMatch(motif);
    expect(lireRapprochement({ ...d, lien: "skos:exactMatch", sens: "réciproque" })).toHaveProperty("lu");
  });
  it("une version nouvelle fait relire les décisions touchées, et elles seules", () => {
    const apres = ecrireLesVocabulaires({ ...FICHIERS, "choses.ttl": FICHIERS["choses.ttl"].replace("owl:sameAs wd:Q990001 ;", "").replace('"Brûleur"@fr', '"Vase"@fr').replace(/chose:140 a.*\n/, "") }, "suivante");
    const { lus } = lireLesRapprochements(JSON.stringify(DECISIONS));
    const c = comparerLesVersions(index, ouvrirLeDossier(apres.dossier), lus, [CONFLIT]);
    apres.retirer();
    expect(c.vocabulaires[0]).toMatchObject({ ajoutes: [], retires: [`${URI.chose}140`], changes: [{ uri: `${URI.chose}29`, quoi: ["libellés"] }, { uri: `${URI.chose}396`, quoi: ["liens"] }, { uri: `${URI.chose}554`, quoi: ["liens"] }] });
    expect(c.aRelire.map(x => x.raison)).toEqual(["ont changé : libellés", "la source n'écrit plus ce lien : la suspension peut être levée"]);
    expect(comparerLesVersions(index, index, lus, [CONFLIT]).aRelire).toEqual([]);
  });
});

describe("le chemin dans l'adresse", () => {
  const centre = { type: "molécule", id: 3 } as const;
  it("se relit, garde la question et les filtres, et suit d'une molécule à l'autre seulement", () => {
    const s = { ...selectionParDefaut(centre), question: "d'où ?", sigles: ["L" as const], voc: ["odorants:38", "flavornet:aromatic_smoke"] };
    const q = ecrireSelection(s, "?onglet=x");
    expect(q).toContain("voc=odorants:38>flavornet:aromatic_smoke");
    expect(lireSelection(q, centre)).toEqual(s);
    expect(selectionDArrivee(s, { type: "molécule", id: 4 }, { plante: [], "molécule": [], article: [], "énoncé": [], "lieu-période": [] })).toMatchObject({ question: "d'où ?", sigles: ["L"], voc: s.voc });
    expect(selectionDArrivee(s, { type: "plante", id: 4 }, { plante: [], "molécule": [], article: [], "énoncé": [], "lieu-période": [] }).voc).toBeUndefined();
    expect(ecrireSelection(selectionParDefaut(centre))).toBe("");
  });
  it("s'arrête à ce qui ne se lit pas, et garde le départ quand il est long", () => {
    expect(lireChemin("a:b")).toEqual([]);
    expect(lireChemin("nez:a><script>nez:b")).toEqual(["nez:a"]);
    let c = ["corps:38", "nez:x"];
    for (let i = 0; i < 20; i++) c = avancer(c, `nez:${i}`);
    expect([c.length, c[0], c[1], c[11]]).toEqual([12, "corps:38", "nez:x", "nez:19"]);
  });
});

describe("la porte", () => {
  const avant = { ...process.env };
  afterEach(() => { process.env = { ...avant }; });
  it("sans la variable : rien ; hors d'un site d'essai : ignorés ; dossier absent : le site sert", () => {
    delete process.env.SITE_LECTURE_SEULE;
    delete process.env.SITE_ACCESS_PASSWORD;
    expect(ouvrirLEssai({})).toEqual({ index: null, rapprochements: [], messages: [] });
    expect(ouvrirLEssai({ dossier: essai.dossier })).toMatchObject({ index: null, messages: [expect.stringMatching(/il manque SITE_LECTURE_SEULE=1 et SITE_ACCESS_PASSWORD/)] });
    process.env.VOCABULAIRES_EXTERNES = essai.dossier;
    expect(texteDuBandeau()).not.toContain("vocabulaires");
    process.env.SITE_LECTURE_SEULE = "1";
    process.env.SITE_ACCESS_PASSWORD = "inventé";
    expect(texteDuBandeau()).toContain("+ vocabulaires externes");
    expect(ouvrirLEssai({ dossier: "/nulle/part" })).toMatchObject({ index: null, messages: [expect.stringContaining("absent")] });
    expect(ouvrirLEssai({ dossier: essai.dossier, rapprochements: "/nulle/part.json" }).messages.at(-1)).toMatch(/absent/);
  });
});

const REELS = process.env.VOCABULAIRES_REELS ?? path.resolve("data", "vocabulaires", "aa586b1");
const presents = fs.existsSync(path.join(REELS, "manifeste.json"));
describe.skipIf(!presents)("les vrais fichiers, à la révision du manifeste", () => {
  const reel = presents ? ouvrirLeDossier(REELS, lireLesLiensSuspendus()) : null!;
  const O = "http://data.odeuropa.eu/vocabulary/";
  it("retrouve les comptes du brief", () => {
    expect(reel.refus).toEqual([]);
    expect(reel.manifeste.revision).toBe(manifeste.revision);
    const lus = reel.ouverts.filter(v => !v.renvoisSeulement);
    expect(lus.map(v => [v.cle, v.concepts, v.libelles])).toEqual([["objets", 685, 4194], ["gestes", 36, 193], ["lieux", 138, 928], ["dravnieks", 146, 181], ["flavornet", 495, 495], ["livre", 43, 43]]);
    expect([lus.reduce((n, v) => n + v.concepts, 0), lus.reduce((n, v) => n + v.libelles, 0)]).toEqual([1543, 6034]);
  });
  it("les quatre règles, sur trois graphies qui se ressemblent", () => {
    // Une règle large retrouve ce que trouvent les plus strictes : les comptes se cumulent.
    const ordre: Regle[] = ["chaîne identique", "forme entière, casse ignorée", "forme entière, casse et accents ignorés", "fragment"];
    const cumul = ordre.map((_, i) => {
      const parGraphie = ["Oud", "oud", "poudré"].map(q => reel.chercher(q).regles.filter(r => ordre.indexOf(r.regle) >= 0 && ordre.indexOf(r.regle) <= i).flatMap(r => r.concepts.map(c => c.uri)));
      return [parGraphie.filter(l => l.length).length, new Set(parGraphie.flat()).size];
    });
    expect(cumul).toEqual([[1, 1], [2, 1], [3, 2], [3, 15]]);
  });
  it("Oud : le renvoi vers l'instrument est gardé et suspendu", () => {
    const c = reel.lire("objets:396")!;
    expect(c.liens.filter(l => l.suspension).map(l => l.uri)).toEqual(["http://www.wikidata.org/entity/Q191000"]);
    expect(c.liens.length).toBeGreaterThan(1);
    expect(c.source).toMatchObject({ ligne: 4199 });
  });
  it("poudré : une ressemblance d'écriture, dite comme telle", () => {
    expect(reel.chercher("poudré").regles[0]).toMatchObject({ regle: "forme entière, casse et accents ignorés", concepts: [{ uri: `${O}olfactory-objects/216`, libelleTrouve: { texte: "Poudre", sorte: "alternatif" } }] });
  });
  it("29 : un encensoir, un geste, une serre, et le clou de girofle de Dravnieks", () => {
    const c = reel.lire("objets:29")!;
    expect([c, ...c.memeNumero].map(x => [x.nature, x.libelle?.texte])).toEqual([["objet ou matière", "Encensoir"], ["geste", expect.any(String)], ["lieu", expect.any(String)], ["descripteur d'odeur", "Clove"]]);
  });
  it("guaiacol, smoke dans Aromatic, syringol ; puis Mineral et Maillard", () => {
    expect(reel.odorantsDe({ cas: "90-05-1", qid: "Q412403", noms: [] }).map(o => o.concept.ref)).toEqual(["odorants:38"]);
    const lien = reel.lire("odorants:38")!.liens.find(l => l.concept?.ref === "flavornet:aromatic_smoke")!;
    expect(lien).toMatchObject({ sens: "entrant", verbe: "skos:related", concept: { parents: ["Aromatic"] }, provenance: { fichier: "flavornet-odors.ttl", ligne: 3568 }, aussi: { fichier: "flavornet-odors.ttl" } });
    expect(reel.lire("flavornet:aromatic_smoke")!.liens.filter(l => l.verbe === "skos:related").map(l => l.concept?.libelle?.texte)).toEqual(["guaiacol", "syringol"]);
    expect(reel.identifiantsDe(`${O}flavornet/odorants/39`)).toEqual({ cas: "91-10-1", qid: "Q421420" });
    const m = reel.passer("flavornet:aromatic_smoke", "flavornet:mineral_smoke")!;
    expect([m.voisins.conserves.length, m.voisins.apparus.map(v => v.libelle?.texte), m.mots]).toEqual([0, ["p-cresol"], { conserves: ["medicine", "phenol"], apparus: [], quittes: ["sweet"] }]);
    const y = reel.passer("flavornet:mineral_smoke", "flavornet:maillard_smoke")!;
    expect([y.voisins.conserves.length, y.voisins.apparus.length, y.mots]).toEqual([0, 2, { conserves: [], apparus: ["mold", "roast", "rubber"], quittes: ["medicine", "phenol"] }]);
  });
  it("smoke : cinq descripteurs de Flavornet, huit odorants", () => {
    const cinq = reel.chercher("smoke").regles.flatMap(r => r.concepts).filter(c => c.ref.startsWith("flavornet:") && c.libelle?.texte === "smoke");
    expect([cinq.length, new Set(cinq.flatMap(c => reel.liensDe(c.uri).filter(l => l.verbe === "skos:related").map(l => l.uri))).size]).toEqual([5, 8]);
  });
  it("incense : trois concepts, trois identifiants", () => {
    const c = reel.lire("objets:269")!;
    expect([c.uri, ...c.memeMot.map(m => m.uri)]).toEqual([`${O}olfactory-objects/269`, `${O}dravnieks/descriptors/93`, `${O}historic-book/incense`]);
  });
});
