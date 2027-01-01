/** Lot X1, parcours 3, sans base : les repères du corpus, « mot » comme objet du site, dans le fil et les adresses. */
import { describe, expect, it } from "vitest";
import { chercherDesMots } from "./lexique/chercher";
import { corpusDesMots } from "./lexique/corpus";
import { ficheDuSite, motsDeLObjet } from "./lexique/fiche";
import { empiler, enJson, enMarkdown, enqueteVide, enquetePublique, epingler, lireEnquete, type Etape } from "../shared/enquete";
import { TYPES_DE_CENTRE, adresseDUnMot, adresseDeLaSelection, lireCentre, lireSelection, selectionParDefaut } from "../shared/exploration";
import { RAISONS_PAR_L_ECRITURE } from "../shared/lexique";
import { adresseDUnObjet, libelleDUnObjet } from "../shared/objets";

const c = corpusDesMots().corpus!;

describe("les repères du corpus", () => {
  it.each([
    ["حرمل", ["harmal"], 9],
    ["熏籠", ["xunlong", "hunrong"], 0],
    ["oud", ["ud"], 9],
    ["vāsa", ["vasa1", "vasa2", "vasa3"], 1],
    ["香", ["xiang", "chenxiang", "jinko", "ruxiang", "xunluxiang", "muxiang"], 0],
    ["薰", ["xun", "xunluxiang", "xunlong", "xunxi"], 7],
    ["沉香", ["chenxiang", "jinko"], 12],
    ["isiriq", ["isiriq", "tutatish"], 9], // « isiriq tutatish » : un mot d'un nom composé (lot S2)
    ["адыраспан", ["adyraspan"], 16],
  ])("%s : %j par l'écriture, %i par renvoi", (q, attendus, autres) => {
    const g = chercherDesMots(c, q);
    const par = (ecriture: boolean) => g.filter(x => RAISONS_PAR_L_ECRITURE.includes(x.raison) === ecriture).flatMap(x => x.resultats.map(r => r.mot.cle));
    expect(par(true)).toEqual(attendus);
    expect(par(false)).toHaveLength(autres);
  });

  it("43 mots désignent une chose, 35 une fiche du site, 26 aucune", () => {
    const site = new Map(c.entites.map(e => [e.id, ficheDuSite(e.identifiants.site)]));
    const designent = c.termes.filter(t => t.sens.some(s => s.designe));
    expect([designent.length, designent.filter(t => t.sens.some(s => s.designe && site.get(s.designe))).length, c.termes.length - designent.length]).toEqual([43, 35, 26]);
  });

  it.each([[2280002, 10], [150008, 10], [3030011, 4], [3000007, 1], [3030115, 1], [3030080, 1], [3000017, 1], [540015, 1], [3030020, 0]])("fiche plante %i : %i mots", (id, n) => expect(motsDeLObjet(c, "plante", id)).toHaveLength(n));
  it("préparation 120183 : dix mots, chacun avec sa source courte et sa relecture", () => {
    const mots = motsDeLObjet(c, "matière", 120183);
    expect(mots).toHaveLength(10);
    for (const m of mots) expect([m.sources.length > 0 && m.sources.every(Boolean), m.relecture], m.cle).toEqual([true, "non relu"]);
  });
});

describe("« mot », un objet du site", () => {
  it("a sa fiche, par sa clé, et n'est pas un centre", () => {
    expect([libelleDUnObjet("mot"), libelleDUnObjet("mot", 2), adresseDUnObjet("mot", "harmal"), adresseDUnObjet("mot", "ud-fa")]).toEqual(["mot", "mots", "/mots/harmal", "/mots/ud-fa"]);
    expect(TYPES_DE_CENTRE).not.toContain("mot");
    expect(lireCentre("mot:harmal")).toBeNull();
    expect(adresseDUnMot("harmal", "où ? & quand")).toBe("/mots/harmal?question=où%20?%20%26%20quand");
  });

  it("s'épingle dans l'adresse d'une vue, et s'y relit", () => {
    const s = { ...selectionParDefaut({ type: "plante", id: 7 } as const), epingles: [{ type: "mot", id: "harmal" }, { type: "plante", id: 4 }] };
    const adresse = adresseDeLaSelection(s, true);
    expect(adresse).toContain("ep=mot:harmal,plante:4");
    expect(lireSelection(new URL(`http://x.test${adresse}`).search, s.centre).epingles).toEqual(s.epingles);
  });

  it("est une étape du fil et une ligne des deux exports, qui se relisent", () => {
    const e = (type: string, id: string | number, nom: string, adresse: string): Etape => ({ type, id, nom, adresse, heure: "2026-12-29T10:00:00.000Z", sigles: [] });
    const [recherche, mot, plante] = [e("recherche", "حرمل", "حرمل", "/explorer?q=حرمل"), e("mot", "harmal", "حَرْمَل", "/mots/harmal"), e("plante", 2280002, "Peganum harmala", "/explorer?centre=plante:2280002&rendu=dossier")];
    const fil = epingler(empiler(empiler(enqueteVide(), recherche, mot), mot, plante), { type: "mot", id: "harmal", nom: "حَرْمَل", adresse: "/mots/harmal" });
    expect(fil.etapes.map(x => x.type)).toEqual(["recherche", "mot", "plante"]);
    const md = enMarkdown(fil);
    expect(md).toContain("2. [حَرْمَل](/mots/harmal) — mot");
    expect(md).toContain("- [حَرْمَل](/mots/harmal) — mot");
    expect(lireEnquete(enJson(fil))).toEqual(fil);
    expect(enquetePublique(fil)).toEqual({ enquete: fil, laissees: 0 });
  });
});
