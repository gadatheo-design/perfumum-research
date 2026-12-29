/**
 * Essai SKOS : un lecteur de Turtle réduit à ce que les fichiers d'Odeuropa emploient (préfixes, IRI, noms
 * préfixés, chaînes avec langue ou type, nombres, « ; » et « , »). Tout le reste (nœud anonyme, liste,
 * RDF-star, @base) lève une erreur avec sa ligne : un fichier est lu en entier ou refusé, jamais à moitié.
 * Chaque triplet garde la ligne où son objet est écrit.
 */
export interface Litteral {
  valeur: string;
  langue: string | null;
}
export interface Triplet {
  s: string;
  p: string;
  /** Une chaîne : l'URI de l'objet. */
  o: string | Litteral;
  ligne: number;
}

const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const JETON =
  /(?<blanc>\s+|#[^\n]*)|(?<prefixe>@prefix\b|PREFIX\b)|<(?!<)(?<iri>[^<>"{}|^`\\\s]*)>|(?<longue>"""(?:[^"\\]|\\[^]|"(?!""))*""")|(?<courte>"(?:[^"\\\n\r]|\\.)*")|(?<langue>@[a-zA-Z]+(?:-[a-zA-Z0-9]+)*)|(?<type>\^\^)|(?<nombre>[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\p{L}\w:]))|(?<nom>[\p{L}\d_-]*:(?:(?:[\p{L}\p{M}\d_:-]|%[\da-fA-F]{2}|\\[^\s]|\.(?=[\p{L}\p{M}\d_:%\\.-]))*))|(?<mot>true|false|a)(?![\p{L}\w:])|(?<signe>[.;,])/uy;
const ECHAPPES: Readonly<Record<string, string>> = { t: "\t", n: "\n", r: "\r", b: "\b", f: "\f", '"': '"', "'": "'", "\\": "\\" };
const depuisLaChaine = (t: string) =>
  t.replace(/\\(?:u([\da-fA-F]{4})|U([\da-fA-F]{8})|(.))/gsu, (tout, u, U, c) => {
    if (u ?? U) return String.fromCodePoint(parseInt(u ?? U, 16));
    if (!(c in ECHAPPES)) throw new Error(`échappement inconnu « ${tout} »`);
    return ECHAPPES[c];
  });

type Jeton = { genre: string; texte: string; ligne: number };

function* jetons(texte: string): Generator<Jeton> {
  let ligne = 1;
  const motif = new RegExp(JETON.source, JETON.flags);
  while (motif.lastIndex < texte.length) {
    const debut = motif.lastIndex;
    const m = motif.exec(texte);
    if (!m) throw new Error(`ligne ${ligne} : écriture Turtle non prise en charge, « ${texte.slice(debut, debut + 20).split("\n")[0]} »`);
    const [genre, valeur] = Object.entries(m.groups!).find(([, v]) => v !== undefined)!;
    if (genre !== "blanc") yield { genre, texte: valeur, ligne };
    ligne += m[0].split("\n").length - 1;
  }
}

export function lireTurtle(texte: string): { triplets: Triplet[]; prefixes: Map<string, string> } {
  const prefixes = new Map<string, string>();
  const triplets: Triplet[] = [];
  const flux = jetons(texte.replace(/^\uFEFF/, ""));
  let j = flux.next();
  const refuser = (attendu: string): never => {
    throw new Error(j.done ? `fin du fichier : ${attendu} attendu` : `ligne ${j.value.ligne} : ${attendu} attendu, « ${j.value.texte.slice(0, 40)} » lu`);
  };
  const est = (genre: string, valeur?: string) => !j.done && j.value.genre === genre && (valeur === undefined || j.value.texte === valeur);
  const prendre = (genre: string, attendu: string, valeur?: string): Jeton => {
    if (!est(genre, valeur)) refuser(attendu);
    const pris = j.value as Jeton;
    j = flux.next();
    return pris;
  };
  const uri = (attendu: string): string => {
    if (est("iri")) return prendre("iri", attendu).texte.replace(/\\u([\da-fA-F]{4})/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));
    const n = est("nom") ? (j.value as Jeton).texte : refuser(attendu);
    const i = n.indexOf(":");
    const base = prefixes.get(n.slice(0, i));
    if (base === undefined) return refuser(`préfixe déclaré (« ${n.slice(0, i)}: »)`);
    j = flux.next();
    return base + n.slice(i + 1).replace(/\\(.)/gu, "$1");
  };
  const objet = (): Triplet["o"] => {
    if (est("nombre") || est("mot", "true") || est("mot", "false")) {
      const valeur = (j.value as Jeton).texte;
      j = flux.next();
      return { valeur, langue: null };
    }
    if (!est("longue") && !est("courte")) return uri("un objet");
    const { genre, texte: brut } = j.value as Jeton;
    const bord = genre === "longue" ? 3 : 1;
    const valeur = depuisLaChaine(brut.slice(bord, -bord));
    j = flux.next();
    if (est("langue")) return { valeur, langue: prendre("langue", "une langue").texte.slice(1).toLowerCase() };
    if (est("type")) {
      j = flux.next();
      uri("un type");
    }
    return { valeur, langue: null };
  };

  while (!j.done) {
    if (est("prefixe")) {
      const arobase = prendre("prefixe", "@prefix").texte.startsWith("@");
      const nom = prendre("nom", "un préfixe").texte;
      if (!nom.endsWith(":") || nom.indexOf(":") !== nom.length - 1) refuser("un préfixe");
      prefixes.set(nom.slice(0, -1), prendre("iri", "l'adresse du préfixe").texte);
      if (arobase) prendre("signe", "un point", ".");
      continue;
    }
    const s = uri("un sujet");
    for (;;) {
      const p = est("mot", "a") ? (prendre("mot", "a"), RDF_TYPE) : uri("un verbe");
      do {
        const { ligne } = j.done ? { ligne: 0 } : j.value;
        triplets.push({ s, p, o: objet(), ligne });
      } while (est("signe", ",") && prendre("signe", ","));
      if (!est("signe", ";")) break;
      while (est("signe", ";")) prendre("signe", ";");
      if (est("signe", ".")) break;
    }
    prendre("signe", "un point", ".");
  }
  return { triplets, prefixes };
}
