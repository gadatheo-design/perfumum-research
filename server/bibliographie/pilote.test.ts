/**
 * Le pilote de la littérature reliée (lot L, étape 2), sur des réponses enregistrées.
 *
 * Aucune demande ne part sur le réseau : `rejouer()` répond par les fichiers de
 * server/test-support/pilote/reponses/ (réponses réelles de Wikidata, d'OpenAlex et d'Europe PMC,
 * enregistrées le 11.12.2026 par tools/enregistrer-reponses-pilote.ts, Wikidata de nouveau le
 * 19.12.2026 avec --seulement-wikidata) et lève une erreur pour
 * toute autre demande. La base est synthétique (server/test-support/pilote/base-synthetique.ts) :
 * elle garde chaque instruction reçue, ce qui permet de vérifier qu'un passage ne fait que lire.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOpenAlexClient, resetOpenAlexClient, type OpenAlexClient } from "../_core/openalex";
import { baseSynthetique } from "../test-support/pilote/base-synthetique";
import { REGLAGES_ENREGISTRES, rejouer } from "../test-support/pilote/rejouer";
import { chercherEntites, EcritureRefusee, estUneLecture, lectureSeule } from "./base";
import {
  COLONNES_DU_CONTROLE,
  COLONNES_TSV,
  controlerTousLesDoi,
  lancerPilote,
  progressionDe,
  viderLaMemoireDuPilote,
  type Candidat,
  type ResultatPilote,
} from "./pilote";

type Rejeu = ReturnType<typeof rejouer>;

let rejeu: Rejeu;
let openalex: OpenAlexClient;

beforeEach(() => {
  rejeu = rejouer();
  vi.stubGlobal("fetch", rejeu.fetch);
  openalex = createOpenAlexClient({ apiKey: null, fetch: rejeu.fetch, sleep: async () => undefined });
  viderLaMemoireDuPilote();
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetOpenAlexClient();
  viderLaMemoireDuPilote();
});

async function passage(type: "plante" | "molecule" | "axe", id: number, base = baseSynthetique()): Promise<ResultatPilote> {
  return lancerPilote({ type, id }, { lire: base.lire, openalex, ...REGLAGES_ENREGISTRES });
}

const de = (resultat: ResultatPilote, methode: Candidat["methode"]) => resultat.candidats.filter(c => c.methode === methode);
const bilan = (resultat: ResultatPilote, methode: Candidat["methode"]) => resultat.methodes.find(m => m.methode === methode)!;

describe("un passage sur les réponses enregistrées", () => {
  it("rejoue chaque passage sans demande inconnue", async () => {
    for (const [type, id] of [["plante", 150008], ["molecule", 30002], ["axe", 4]] as const) {
      viderLaMemoireDuPilote();
      const resultat = await passage(type, id);
      expect(rejeu.inconnues, `${type} ${id}`).toEqual([]);
      for (const m of resultat.methodes) expect(m.etat, `${type} ${id}, méthode ${m.methode} : ${m.note}`).toMatch(/^(faite|sans objet)$/);
    }
  });

  it("A, LOTUS par Wikidata : les composés de la plante, rapprochés par identifiant Wikidata puis par InChIKey", async () => {
    const resultat = await passage("plante", 150008);
    const a = de(resultat, "A");
    expect(bilan(resultat, "A").etat).toBe("faite");
    expect(a.length).toBeGreaterThan(0);
    // Limonène (Q278809) : rapproché par son identifiant ; notre lien plante–molécule existe.
    const limonene = a.filter(c => c.autres_entites.includes("molecule:51:"));
    expect(limonene.length).toBeGreaterThan(0);
    expect(limonene[0].detail_source).toMatch(/Q278809 trouvé dans Q133964 ; rapproché par identifiant Wikidata/);
    expect(limonene[0].lien_en_base).toMatch(/^oui \(plant_molecules/);
    // Acide élémolique : aucun identifiant Wikidata dans la base, rapproché par son InChIKey.
    const elemolique = a.filter(c => c.autres_entites.includes("molecule:52:"));
    expect(elemolique.length).toBeGreaterThan(0);
    expect(elemolique[0].detail_source).toMatch(/rapproché par InChIKey/);
    expect(elemolique[0].lien_en_base).toBe("non");
    // Chaque couple porte la référence de l'énoncé : son DOI, son titre, son année.
    for (const c of a) {
      expect(c.doi).toMatch(/^10\./);
      expect(c.titre).not.toBe("");
      expect(String(c.annee)).toMatch(/^\d{4}$/);
      expect(c.detail_source).toMatch(/référence Q\d+/);
    }
    expect(bilan(resultat, "A").comptes.rapproches_par_inchikey).toBeGreaterThan(0);
  });

  it("A, pour une molécule : les plantes qui la portent", async () => {
    const resultat = await passage("molecule", 30002);
    const a = de(resultat, "A");
    expect(a.some(c => c.autres_entites.includes("plante:150008:Boswellia sacra"))).toBe(true);
    expect(a.every(c => /Q410932 trouvé dans Q\d+/.test(c.detail_source))).toBe(true);
  });

  it("B, OpenAlex et phrases exactes : chaque extrait est une phrase du titre ou du résumé qui nomme l'entité", async () => {
    const resultat = await passage("plante", 150008);
    const b = de(resultat, "B");
    expect(b.length).toBeGreaterThan(0);
    expect(bilan(resultat, "B").comptes.recherches).toBeLessThanOrEqual(3);
    for (const c of b) {
      expect(["titre", "resume"]).toContain(c.position);
      expect(c.extrait.toLowerCase()).toMatch(/boswellia (sacra|carteri|bhaw-dajiana)/);
      expect(c.detail_source).toMatch(/^OpenAlex, recherche « .+ » dans le titre et le résumé/);
    }
    // Une phrase prise au titre est le titre lui-même.
    for (const c of b.filter(c => c.position === "titre")) expect(c.extrait).toBe(c.titre);
  });

  it("B : les autres entités qu'une phrase nomme sont données", async () => {
    const resultat = await passage("molecule", 30002);
    const b = de(resultat, "B");
    expect(b.length).toBeGreaterThan(0);
    for (const c of b) expect(c.extrait.toLowerCase()).toMatch(/linal(o|oo)l|78-70-6/);
    const autres = b.filter(c => c.autres_entites !== "");
    expect(autres.length).toBeGreaterThan(0);
    for (const c of autres) {
      expect(c.autres_entites).toMatch(/^(plante|molecule):\d+:/);
      // L'entité elle-même n'est pas une « autre » entité.
      expect(c.autres_entites).not.toMatch(/molecule:30002:/);
    }
  });

  it("C, annotations Europe PMC : texte exact, contexte, et rapprochement par ChEBI ou par taxon NCBI", async () => {
    const plante = await passage("plante", 150008);
    const c1 = de(plante, "C");
    expect(c1.length).toBeGreaterThan(0);
    for (const c of c1) {
      expect(c.pmid !== "" || /PMC/.test(c.detail_source)).toBe(true);
      expect(c.detail_source).toMatch(/^Europe PMC, annotation « .+ » \((Organisms|Chemicals)\), rapprochée par /);
      expect(c.extrait).not.toBe("");
    }
    expect(c1.some(c => /rapprochée par taxon NCBI 173701/.test(c.detail_source))).toBe(true);

    viderLaMemoireDuPilote();
    const molecule = await passage("molecule", 30002);
    expect(de(molecule, "C").some(c => /annotation « linalool » \(Chemicals\), rapprochée par ChEBI 17580/.test(c.detail_source))).toBe(true);
  });

  it("D, liens déjà en base : date, type, note, et le DOI de chaque fiche contrôlé dans OpenAlex", async () => {
    const resultat = await passage("plante", 150008);
    const d = de(resultat, "D");
    const parFiche = (n: number) => d.find(c => c.detail_source.includes(`fiche bibliography_entries n° ${n} `))!;
    expect(parFiche(901).detail_source).toMatch(/note : Relu ; DOI concordant/);
    expect(parFiche(901).lien_en_base).toBe("oui (bibliography_entity_links, supporting, 2025-06-02)");
    expect(parFiche(902).detail_source).toMatch(/note : Lié automatiquement par LLM ; DOI d'un autre article \(OpenAlex : « /);
    expect(parFiche(902).lien_en_base).toBe("oui (bibliography_entity_links, primary_source, 2026-03-04)");
    expect(parFiche(903).detail_source).toMatch(/DOI introuvable dans OpenAlex/);
    // Les comptes vont par DOI, pas par lien.
    expect(bilan(resultat, "D").comptes).toMatchObject({ fiches_avec_doi: 3, doi_concordants: 1, doi_d_un_autre_article: 1, doi_introuvables: 1 });
    // Lot N4a : 4 liens (bibliography_entity_links) ; les 2 du texte JSON des fiches 901 et 903 ne sont plus lus.
    expect(bilan(resultat, "D").note).toBe("4 liens lus en base, 3 DOI contrôlés : 1 concordant, 1 d'un autre article, 1 introuvable.");
  });

  it("D ne lit plus les colonnes JSON de bibliography_entries (lot N4a : vidées, la table des liens fait foi)", async () => {
    const resultat = await passage("molecule", 30002);
    const d = de(resultat, "D");
    expect(d.some(c => c.lien_en_base.includes("bibliography_entries.linked_"))).toBe(false);
    // Le lien de la même fiche dans bibliography_entity_links reste lu.
    expect(d.some(c => c.lien_en_base.startsWith("oui (bibliography_entity_links, historical"))).toBe(true);
  });

  it("E, recherche sémantique pour un axe : des suggestions, et rien pour une plante", async () => {
    const axe = await passage("axe", 4);
    const e = de(axe, "E");
    expect(e.length).toBe(5);
    for (const c of e) expect(c.detail_source).toMatch(/^suggestion : recherche sémantique d'OpenAlex/);
    expect(rejeu.appels.some(url => url.includes("search.semantic="))).toBe(true);

    viderLaMemoireDuPilote();
    const plante = await passage("plante", 150008);
    expect(bilan(plante, "E").etat).toBe("sans objet");
    expect(bilan(axe, "A").etat).toBe("sans objet");
  });

  it("le coût OpenAlex du passage est la somme des coûts lus, et la durée est donnée", async () => {
    const resultat = await passage("plante", 150008);
    expect(resultat.appelsOpenAlex).toBeGreaterThan(0);
    expect(resultat.appelsOpenAlex).toBeLessThanOrEqual(resultat.maxAppelsOpenAlex);
    expect(resultat.coutOpenAlexUsd).toBeGreaterThan(0);
    expect(resultat.dureeMs).toBeGreaterThanOrEqual(0);
    expect(resultat.dureeMaxMs).toBe(60_000);
  });

  it("aucun candidat ne crée de lien : le pilote n'écrit ni « primary_source » ni aucun type", async () => {
    const resultat = await passage("plante", 150008);
    for (const c of resultat.candidats.filter(c => c.methode !== "D")) expect(c.lien_en_base).toMatch(/^(non|oui \(plant_molecules)/);
  });
});

describe("lecture seule", () => {
  it("un passage n'envoie à la base que des SELECT : aucun INSERT, UPDATE ni DELETE", async () => {
    const base = baseSynthetique();
    await passage("plante", 150008, base);
    await passage("axe", 4, base);
    await controlerTousLesDoi({}, { lire: base.lire, openalex });
    expect(base.instructions.length).toBeGreaterThan(5);
    for (const sql of base.instructions) {
      expect(sql).toMatch(/^\s*SELECT\b/i);
      expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|REPLACE)\b/i);
      expect(estUneLecture(sql)).toBe(true);
    }
  });

  it("le lecteur du pilote refuse toute écriture avant qu'elle n'atteigne la base", async () => {
    const recues: string[] = [];
    const lire = lectureSeule(async sql => {
      recues.push(sql);
      return [];
    });
    for (const sql of [
      "INSERT INTO bibliography_entity_links (entity_type) VALUES ('plant')",
      "UPDATE bibliography_entries SET doi = NULL",
      "DELETE FROM bibliography_entity_links",
      "REPLACE INTO plants VALUES (1)",
      "SELECT 1; DELETE FROM plants",
      "SELECT * FROM plants FOR UPDATE",
      "SELECT * INTO OUTFILE '/tmp/x' FROM plants",
      "  insert into plants values (1)",
    ]) {
      await expect(lire(sql), sql).rejects.toBeInstanceOf(EcritureRefusee);
    }
    expect(recues).toEqual([]);
    await lire("SELECT id FROM plants WHERE id = ?", [1]);
    expect(recues).toHaveLength(1);
  });
});

describe("le fichier TSV", () => {
  it("est bien formé : en-tête commenté, 19 colonnes, une ligne par candidat", async () => {
    const resultat = await passage("plante", 150008);
    const lignes = resultat.tsv.split("\n");
    expect(lignes.pop()).toBe("");
    expect(resultat.tsv).not.toMatch(/\r/);
    const commentaires = lignes.filter(l => l.startsWith("# "));
    const reste = lignes.filter(l => !l.startsWith("# "));
    expect(lignes.slice(0, commentaires.length)).toEqual(commentaires);
    expect(reste[0]).toBe(COLONNES_TSV.join("\t"));
    expect(COLONNES_TSV).toHaveLength(19);
    expect(reste.length - 1).toBe(resultat.candidats.length);
    for (const ligne of reste.slice(1)) expect(ligne.split("\t")).toHaveLength(19);

    // L'en-tête donne les candidats par méthode, le coût OpenAlex et la durée.
    const entete = Object.fromEntries(commentaires.map(l => l.slice(2).split("\t")).map(([k, ...v]) => [k, v]));
    expect(entete.candidats).toEqual([String(resultat.candidats.length)]);
    expect(Number(entete.cout_openalex_usd[0])).toBeCloseTo(resultat.coutOpenAlexUsd, 6);
    expect(entete.duree_s).toHaveLength(1);
    for (const m of resultat.methodes) expect(entete[`methode_${m.methode}`][0]).toBe(String(m.candidats));
  });

  it("une valeur qui porte une tabulation ou un saut de ligne ne casse pas la ligne", async () => {
    const resultat = await passage("plante", 150008);
    const piege = { ...resultat.candidats[0], titre: "un\ttitre\nsur deux lignes", extrait: "a\r\nb" };
    const { candidatsEnTsv } = await import("./pilote");
    const tsv = candidatsEnTsv({ ...resultat, candidats: [piege] });
    const derniere = tsv.replace(/\n$/, "").split("\n").pop()!;
    expect(derniere.split("\t")).toHaveLength(19);
    expect(derniere).toContain("un titre sur deux lignes");
  });
});

describe("limites d'un passage", () => {
  it("un second passage sort du cache : aucune demande ne repart", async () => {
    await passage("plante", 150008);
    const apres1 = rejeu.appels.length;
    expect(apres1).toBeGreaterThan(0);
    const second = await passage("plante", 150008);
    expect(rejeu.appels.length).toBe(apres1);
    expect(second.appelsOpenAlex).toBe(0);
    expect(second.coutOpenAlexUsd).toBe(0);
    expect(second.candidats.length).toBeGreaterThan(0);
  });

  it("le nombre d'appels OpenAlex est borné, et les liens en base restent rendus", async () => {
    const resultat = await lancerPilote({ type: "plante", id: 150008, maxAppelsOpenAlex: 0 }, { lire: baseSynthetique().lire, openalex, ...REGLAGES_ENREGISTRES });
    expect(resultat.appelsOpenAlex).toBe(0);
    expect(rejeu.appels.filter(url => url.includes("api.openalex.org"))).toEqual([]);
    expect(bilan(resultat, "B").etat).toBe("interrompue");
    expect(bilan(resultat, "B").note).toMatch(/limite de 0 appels/);
    expect(de(resultat, "D")).toHaveLength(4); // lot N4a : sans les 2 liens du texte JSON
    expect(de(resultat, "D").every(c => /DOI non contrôlé|sans DOI/.test(c.detail_source))).toBe(true);
    // A ne dépend pas d'OpenAlex.
    expect(bilan(resultat, "A").etat).toBe("faite");
  });

  it("un passage s'arrête à son échéance, même si une source ne répond jamais", async () => {
    vi.stubGlobal("fetch", (() => new Promise(() => undefined)) as typeof fetch);
    const debut = Date.now();
    const resultat = await lancerPilote({ type: "plante", id: 150008, dureeMaxMs: 300 }, { lire: baseSynthetique().lire, openalex, ...REGLAGES_ENREGISTRES });
    expect(Date.now() - debut).toBeLessThan(5_000);
    expect(resultat.dureeMaxMs).toBe(300);
    const etats = resultat.methodes.map(m => m.etat);
    expect(etats).toContain("interrompue");
    expect(etats.every(e => ["interrompue", "non lancée", "sans objet", "faite", "source injoignable"].includes(e))).toBe(true);
  });

  it("une source injoignable est dite, et les autres méthodes tournent", async () => {
    const vrai = rejeu.fetch;
    vi.stubGlobal("fetch", (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("wikidata.org")) throw new TypeError("fetch failed");
      return vrai(input, init);
    }) as typeof fetch);
    const resultat = await passage("plante", 150008);
    expect(bilan(resultat, "A").etat).toBe("source injoignable");
    expect(de(resultat, "A")).toEqual([]);
    expect(bilan(resultat, "B").etat).toBe("faite");
    expect(bilan(resultat, "D").etat).toBe("faite");
  });

  it("la progression d'un passage se lit pendant et après", async () => {
    const promesse = lancerPilote({ type: "plante", id: 150008, passageId: "essai-1" }, { lire: baseSynthetique().lire, openalex, ...REGLAGES_ENREGISTRES });
    expect(progressionDe("essai-1")?.etat).toBe("en cours");
    const resultat = await promesse;
    const fin = progressionDe("essai-1")!;
    expect(fin.etat).toBe("terminé");
    expect(fin.faites.sort()).toEqual(["A", "B", "C", "D", "E"]);
    expect(fin.candidats).toBe(resultat.candidats.length);
    expect(progressionDe("inconnu")).toBeNull();
  });

  it("une entité absente répond NOT_FOUND", async () => {
    await expect(passage("plante", 999_999)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("choisir une entité", () => {
  it("par son identifiant ou son nom ; les deux axes qui portent le code AX1 sortent tous les deux", async () => {
    const { lire } = baseSynthetique();
    expect((await chercherEntites(lire, "plante", "150008")).map(e => e.id)).toEqual([150008]);
    expect((await chercherEntites(lire, "plante", "santalum")).map(e => e.id)).toEqual([30013]);
    expect((await chercherEntites(lire, "molecule", "78-70-6")).map(e => e.id)).toEqual([30002]);
    expect((await chercherEntites(lire, "axe", "AX1")).map(e => e.id).sort((a, b) => a - b)).toEqual([1, 30001]);
  });
});

describe("contrôler tous les DOI", () => {
  it("lit les DOI par lots et rend les désaccords de titre ou d'année et les DOI portés par plusieurs fiches", async () => {
    const controle = await controlerTousLesDoi({}, { lire: baseSynthetique().lire, openalex });
    expect(rejeu.inconnues).toEqual([]);
    expect(controle.appelsOpenAlex).toBe(1);
    expect(controle.doiDistincts).toBe(3);
    expect(controle.comptes).toEqual({ titre: 1, annee: 1, introuvable: 1, doi_en_double: 1, doi_illisible: 0 });
    const par = (probleme: string) => controle.lignes.filter(l => l.probleme === probleme);
    expect(par("titre")[0].fiche_id).toBe("902");
    expect(par("annee")[0]).toMatchObject({ fiche_id: "905", annee_fiche: "1989", annee_openalex: "1992" });
    expect(par("introuvable")[0].fiche_id).toBe("903");
    expect(par("doi_en_double")[0].doi).toBe("10.1021/np50080a001");
    const doublon = par("doi_en_double")[0];
    expect([doublon.fiche_id, ...doublon.autres_fiches.split(/\D+/).filter(Boolean)].sort()).toEqual(["901", "905"]);

    const lignes = controle.tsv.replace(/\n$/, "").split("\n").filter(l => !l.startsWith("# "));
    expect(lignes[0]).toBe(COLONNES_DU_CONTROLE.join("\t"));
    expect(lignes).toHaveLength(controle.lignes.length + 1);
    for (const ligne of lignes) expect(ligne.split("\t")).toHaveLength(COLONNES_DU_CONTROLE.length);
  });
});
