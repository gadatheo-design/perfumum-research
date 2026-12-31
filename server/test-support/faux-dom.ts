/**
 * Lot X2 : un tout petit document, pour jouer le lecteur de transitions sans navigateur. Le dépôt
 * n'a ni jsdom ni de quoi monter un composant : ce faux document lit une chaîne SVG bien formée
 * (celles de shared/dessin/), répond à `querySelector(All)` pour des sélecteurs simples, et note
 * chaque attribut posé. Ce qu'il ne couvre pas : le rendu, les styles calculés, les événements du
 * pointeur — le garde-fou (Chromium) s'en charge.
 */
export class FauxElement {
  parent: FauxElement | null = null;
  enfants: Array<FauxElement | string> = [];
  attributs = new Map<string, string>();
  constructor(
    readonly tagName: string,
    readonly document: FauxDocument
  ) {}

  getAttribute(nom: string): string | null {
    const v = this.attributs.get(nom);
    return v === undefined ? null : decoder(v);
  }
  setAttribute(nom: string, valeur: string): void {
    this.attributs.set(nom, String(valeur));
    this.document.poses.push(nom);
    this.document.mutations++;
  }
  removeAttribute(nom: string): void {
    this.attributs.delete(nom);
    this.document.mutations++;
  }
  get children(): FauxElement[] {
    return this.enfants.filter((e): e is FauxElement => typeof e !== "string");
  }
  get firstChild(): FauxElement | string | null {
    return this.enfants[0] ?? null;
  }
  get parentNode(): FauxElement | null {
    return this.parent;
  }
  get textContent(): string {
    return this.enfants.map(e => (typeof e === "string" ? e : e.textContent)).join("");
  }
  cloneNode(profond = true): FauxElement {
    const c = new FauxElement(this.tagName, this.document);
    for (const [k, v] of this.attributs) c.attributs.set(k, v);
    if (profond)
      for (const e of this.enfants) {
        if (typeof e === "string") c.enfants.push(e);
        else {
          const f = e.cloneNode(true);
          f.parent = c;
          c.enfants.push(f);
        }
      }
    return c;
  }
  remove(): void {
    if (!this.parent) return;
    this.parent.enfants = this.parent.enfants.filter(e => e !== this);
    this.parent = null;
    this.document.mutations++;
  }
  appendChild<T extends FauxElement>(e: T): T {
    e.remove();
    e.parent = this;
    this.enfants.push(e);
    this.document.mutations++;
    return e;
  }
  insertBefore<T extends FauxElement>(e: T, avant: FauxElement | string | null): T {
    e.remove();
    e.parent = this;
    const i = avant === null ? -1 : this.enfants.indexOf(avant);
    if (i < 0) this.enfants.push(e);
    else this.enfants.splice(i, 0, e);
    this.document.mutations++;
    return e;
  }
  set innerHTML(html: string) {
    this.enfants = [];
    lire(html, this);
    // Dans une couche du dessin (la visée, le départ) : une mutation de plus, pas un nouveau document.
    if (this.parent) {
      this.document.mutations++;
      return;
    }
    this.document.mutations = 0;
    this.document.ecrit = html;
    this.document.ecritures++;
  }
  /** La chaîne posée, tant que rien ne l'a changée ; sinon « <muté> ». */
  get innerHTML(): string {
    return this.document.mutations === 0 ? this.document.ecrit : "<muté>";
  }
  private descendants(): FauxElement[] {
    return this.children.flatMap(e => [e, ...e.descendants()]);
  }
  querySelectorAll(selecteur: string): FauxElement[] {
    const parts = selecteur.trim().split(/\s+/).map(lireSelecteur);
    return this.descendants().filter(e => {
      if (!convient(e, parts[parts.length - 1])) return false;
      let p = e.parent;
      for (let i = parts.length - 2; i >= 0; i--) {
        while (p && p !== this && !convient(p, parts[i])) p = p.parent;
        if (!p || p === this) return false;
        p = p.parent;
      }
      return true;
    });
  }
  querySelector(selecteur: string): FauxElement | null {
    return this.querySelectorAll(selecteur)[0] ?? null;
  }
}

interface Simple {
  tag: string | null;
  classes: string[];
  attributs: Array<{ nom: string; valeur: string | null }>;
}

function lireSelecteur(s: string): Simple {
  const r: Simple = { tag: null, classes: [], attributs: [] };
  const tag = /^[a-zA-Z][\w-]*/.exec(s);
  if (tag) r.tag = tag[0];
  for (const m of s.matchAll(/\.([\w-]+)/g)) r.classes.push(m[1]);
  for (const m of s.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) r.attributs.push({ nom: m[1], valeur: m[2] ?? null });
  return r;
}

function convient(e: FauxElement, s: Simple): boolean {
  if (s.tag && e.tagName !== s.tag) return false;
  const classes = (e.getAttribute("class") ?? "").split(/\s+/);
  if (!s.classes.every(c => classes.includes(c))) return false;
  return s.attributs.every(a => e.attributs.has(a.nom) && (a.valeur === null || decoder(e.attributs.get(a.nom)!) === a.valeur));
}

const decoder = (t: string) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

function lire(html: string, racine: FauxElement): void {
  let ici = racine;
  const jeton = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g;
  for (const m of html.matchAll(jeton)) {
    if (m[5] !== undefined) {
      ici.enfants.push(m[5]);
      continue;
    }
    if (!m[2]) continue;
    if (m[1]) {
      if (ici.parent) ici = ici.parent;
      continue;
    }
    const e = new FauxElement(m[2], racine.document);
    for (const a of m[3].matchAll(/([\w:-]+)="([^"]*)"/g)) e.attributs.set(a[1], a[2]);
    e.parent = ici;
    ici.enfants.push(e);
    if (!m[4]) ici = e;
  }
}

export class FauxDocument {
  /** Le nom de chaque attribut posé par `setAttribute`, dans l'ordre. */
  poses: string[] = [];
  mutations = 0;
  ecrit = "";
  ecritures = 0;
  readonly hote = new FauxElement("div", this);
}

/** Une horloge que le test fait avancer : `requestAnimationFrame` sans navigateur. */
export class FausseHorloge {
  t = 0;
  private suivant = 1;
  private attente = new Map<number, (t: number) => void>();
  maintenant = (): number => this.t;
  demander = (f: (t: number) => void): number => {
    this.attente.set(this.suivant, f);
    return this.suivant++;
  };
  annuler = (id: number): void => {
    this.attente.delete(id);
  };
  /** Avance de `ms`, une image toutes les 16 ms. */
  avancer(ms: number): void {
    const fin = this.t + ms;
    while (this.t < fin) {
      this.t = Math.min(fin, this.t + 16);
      const dus = [...this.attente.entries()];
      this.attente.clear();
      for (const [, f] of dus) f(this.t);
    }
  }
  get enAttente(): number {
    return this.attente.size;
  }
}
