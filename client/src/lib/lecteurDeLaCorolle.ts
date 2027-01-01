/**
 * Lot X2 : le lecteur de transitions de la corolle. Il monte la chaîne de `dessinerCorolle` ; quand
 * la scène change pour le même centre et la même largeur, il joue les images de
 * `interpolerLesScenes` puis remplace le document par la chaîne de la nouvelle scène : l'état
 * d'arrivée est celui de la fonction pure, mouvement ou non.
 *
 * Il ne pose que `transform`, `opacity`, `r`, `cx`, `cy` et `d` : tout style reste dans
 * shared/dessin/. Sans navigateur, il se joue avec une horloge et un document donnés
 * (server/corolle.test.ts).
 */
import {
  dessinerLeDepart,
  ecrireOpacite,
  imageDUneScene,
  interpolerLesScenes,
  opaciteDuDepart,
  opaciteDuPointDuPassage,
  poseDUneMarque,
  transformDuDepart,
  type ImageDeLaCorolle,
  type SceneDeLaCorolle,
} from "@shared/dessin";

export interface Horloge {
  maintenant(): number;
  demander(f: (t: number) => void): number;
  annuler(id: number): void;
}

export const horlogeDuNavigateur: Horloge = {
  maintenant: () => performance.now(),
  demander: f => requestAnimationFrame(f),
  annuler: id => cancelAnimationFrame(id),
};

export interface Montage {
  mouvement: boolean;
  /** En millisecondes. */
  duree: number;
  /** L'image d'où partir, même au premier affichage : l'arrivée d'un changement de centre. */
  depart?: ImageDeLaCorolle | null;
  /**
   * Un fragment de shared/dessin/ posé au-dessus du dessin, qui s'efface sur les premiers 30 % : le
   * point d'un ancien centre qui n'a pas de marque dans la nouvelle figure.
   */
  fantome?: string | null;
  /** Appelée une fois, quand le document est celui de la nouvelle scène. */
  fin?: () => void;
}

/** Les couches qui glissent d'un bloc et s'effacent au départ ; le cœur et la marque choisie sont redessinés au-dessus. */
const COUCHES_DU_DEPART = ["g.decor", "g.noms", "g.traits", "g.marques", "g.pied"] as const;

interface Pieces {
  g: Element;
  clic: Element | null;
  disque: Element | null;
  losange: Element | null;
  trait: Element | null;
  /** L'opacité du trait dans le dessin d'arrivée. */
  opaciteDuTrait: number;
  pointe: Element | null;
  sens: "vers la marque" | "vers le centre" | null;
}

const COUCHES_DU_DECOR = ["g.decor", "g.noms"] as const;

export class LecteurDeLaCorolle {
  private scene: SceneDeLaCorolle | null = null;
  /** L'image affichée, pendant un mouvement. */
  private image: ImageDeLaCorolle | null = null;
  private cours: { id: number; svg: string; fin?: () => void } | null = null;
  /** Le départ vers un autre centre, s'il est en cours. */
  private depart: { id: number } | null = null;
  private fantomes: Element[] = [];

  constructor(
    private readonly hote: HTMLElement,
    private readonly horloge: Horloge = horlogeDuNavigateur
  ) {}

  get enMouvement(): boolean {
    return this.cours !== null;
  }

  /** La scène montée (celle vers laquelle un mouvement va). */
  get sceneMontee(): SceneDeLaCorolle | null {
    return this.scene;
  }

  /** Monte un dessin. `scene` : celle de la corolle, ou null pour un autre dessin (les anneaux), posé d'un coup. */
  montrer(svg: string, scene: SceneDeLaCorolle | null, o: Montage): void {
    const avant = this.scene;
    const meme = avant !== null && scene !== null && avant.centre.type === scene.centre.type && avant.centre.id === scene.centre.id && avant.geometrie.largeur === scene.geometrie.largeur;
    const depart = o.depart ?? (meme ? (this.cours && this.image ? this.image : imageDUneScene(avant!)) : null);
    if (this.cours) this.horloge.annuler(this.cours.id);
    this.cours = null;
    if (this.depart) this.horloge.annuler(this.depart.id);
    this.depart = null;
    this.scene = scene;
    if (!scene || !o.mouvement || !depart || o.duree <= 0) {
      this.poser(svg);
      o.fin?.();
      return;
    }

    // Ce qui part : le décor d'avant, s'il change, et les marques qui ne sont plus dans la scène.
    const racineDAvant = this.hote.querySelector("svg");
    const garderLesFantomes = depart.decor.ancien > depart.decor.nouveau && this.fantomes.length > 0;
    const decorDAvant: Element[] = [];
    if (racineDAvant && depart.empreinte !== scene.decor) {
      if (garderLesFantomes) decorDAvant.push(...this.fantomes.map(f => f.cloneNode(true) as Element));
      else for (const s of COUCHES_DU_DECOR) for (const e of Array.from(racineDAvant.querySelectorAll(s))) if (!this.fantomes.includes(e)) decorDAvant.push(e.cloneNode(true) as Element);
    }
    const restent = new Set(scene.marques.map(p => p.cle));
    const sortantes: Array<{ g: Element; trait: Element | null; pointe: Element | null }> = [];
    if (racineDAvant) {
      const traits = new Map(Array.from(racineDAvant.querySelectorAll("path[data-trait]")).map(e => [e.getAttribute("data-trait")!, e]));
      const pointes = new Map(Array.from(racineDAvant.querySelectorAll("path[data-pointe]")).map(e => [e.getAttribute("data-pointe")!, e]));
      for (const e of Array.from(racineDAvant.querySelectorAll("g[data-marque]"))) {
        const cle = e.getAttribute("data-marque")!;
        if (!restent.has(cle)) sortantes.push({ g: e.cloneNode(true) as Element, trait: (traits.get(cle)?.cloneNode(true) as Element | undefined) ?? null, pointe: (pointes.get(cle)?.cloneNode(true) as Element | undefined) ?? null });
      }
    }

    this.hote.innerHTML = svg;
    const racine = this.hote.querySelector("svg");
    if (!racine) {
      o.fin?.();
      return;
    }
    const decor = COUCHES_DU_DECOR.map(s => racine.querySelector(s)).filter((e): e is Element => e !== null);
    const avantLeDecor = decor[0] ?? null;
    this.fantomes = decorDAvant.map(e => (avantLeDecor?.parentNode ?? racine).insertBefore(e, avantLeDecor));
    const coucheDesMarques = racine.querySelector("g.marques");
    const coucheDesTraits = racine.querySelector("g.traits");
    for (const s of sortantes) {
      coucheDesMarques?.appendChild(s.g);
      if (s.trait) coucheDesTraits?.appendChild(s.trait);
      if (s.pointe) coucheDesTraits?.appendChild(s.pointe);
    }

    const pieces = new Map<string, Pieces>();
    const traits = new Map(Array.from(racine.querySelectorAll("path[data-trait]")).map(e => [e.getAttribute("data-trait")!, e]));
    const pointes = new Map(Array.from(racine.querySelectorAll("path[data-pointe]")).map(e => [e.getAttribute("data-pointe")!, e]));
    for (const g of Array.from(racine.querySelectorAll("g[data-marque]"))) {
      const cle = g.getAttribute("data-marque")!;
      const trait = traits.get(cle) ?? null;
      const pointe = pointes.get(cle) ?? null;
      const sens = pointe?.getAttribute("data-sens");
      pieces.set(cle, {
        g,
        clic: g.querySelector("circle.clic"),
        disque: g.querySelector("circle.marque"),
        losange: g.querySelector("path.marque"),
        trait,
        opaciteDuTrait: Number(trait?.getAttribute("opacity") ?? 1),
        pointe,
        sens: sens === "vers la marque" || sens === "vers le centre" ? sens : null,
      });
    }

    const appliquer = (image: ImageDeLaCorolle) => {
      this.image = image;
      for (const m of image.marques) {
        const p = pieces.get(m.cle);
        if (!p) continue;
        const pose = poseDUneMarque(scene.geometrie, m);
        p.g.setAttribute("opacity", pose.opacite);
        if (p.clic) {
          p.clic.setAttribute("cx", pose.cx);
          p.clic.setAttribute("cy", pose.cy);
        }
        if (p.disque) {
          p.disque.setAttribute("cx", pose.cx);
          p.disque.setAttribute("cy", pose.cy);
          p.disque.setAttribute("r", pose.r);
        }
        if (p.losange) p.losange.setAttribute("d", pose.losange);
        // Les traits suivent leurs marques ; celui d'une marque qui entre ou qui sort paraît et s'efface avec elle.
        const part = m.presence === "reste" ? 1 : m.opacite;
        if (p.trait) {
          p.trait.setAttribute("d", pose.trait);
          p.trait.setAttribute("opacity", ecrireOpacite(p.opaciteDuTrait * part));
        }
        if (p.pointe && p.sens) {
          p.pointe.setAttribute("d", pose.pointe(p.sens));
          p.pointe.setAttribute("opacity", ecrireOpacite(part));
        }
      }
      // Les secteurs et les noms s'effacent puis reviennent, sans se déplacer.
      for (const e of decor) e.setAttribute("opacity", ecrireOpacite(image.decor.nouveau));
      for (const e of this.fantomes) e.setAttribute("opacity", ecrireOpacite(image.decor.ancien));
    };

    const dessus = o.fantome ? racine.querySelector("g[data-visee]") : null;
    if (dessus) dessus.innerHTML = o.fantome!;
    const debut = this.horloge.maintenant();
    const pas = () => {
      const t = (this.horloge.maintenant() - debut) / o.duree;
      if (dessus) dessus.setAttribute("opacity", ecrireOpacite(opaciteDuPointDuPassage(t)));
      if (t >= 1) {
        this.cours = null;
        this.poser(svg);
        o.fin?.();
        return;
      }
      appliquer(interpolerLesScenes(depart, scene, t));
      if (this.cours) this.cours.id = this.horloge.demander(pas);
    };
    appliquer(interpolerLesScenes(depart, scene, 0));
    this.cours = { id: this.horloge.demander(pas), svg, fin: o.fin };
  }

  /**
   * Le départ vers un autre centre (A) : les autres marques s'effacent, la vue glisse d'un bloc, la
   * marque choisie vient au centre et devient le cœur, l'ancien cœur part vers le point opposé.
   * `fin` est appelée une fois, à la fin : c'est elle qui navigue. Sans scène, sans cette marque ou
   * sans durée, elle est appelée tout de suite.
   */
  partir(cle: string, duree: number, fin: () => void): void {
    this.arreter();
    const scene = this.scene;
    const racine = this.hote.querySelector("svg");
    const dessus = racine?.querySelector("g[data-visee]") ?? null;
    if (!scene || !racine || !dessus || duree <= 0 || !scene.marques.some(m => m.cle === cle)) return fin();
    if (this.depart) this.horloge.annuler(this.depart.id);
    const couches = COUCHES_DU_DEPART.map(s => racine.querySelector(s)).filter((e): e is Element => e !== null);
    const coeur = racine.querySelector("g[data-centre]");
    const image = (t: number) => {
      const glissement = transformDuDepart(scene, cle, t);
      for (const c of couches) {
        c.setAttribute("transform", glissement);
        c.setAttribute("opacity", ecrireOpacite(opaciteDuDepart(t)));
      }
      coeur?.setAttribute("opacity", "0");
      dessus.innerHTML = dessinerLeDepart(scene, cle, t);
    };
    const debut = this.horloge.maintenant();
    const pas = () => {
      const t = (this.horloge.maintenant() - debut) / duree;
      image(Math.min(1, t));
      if (t >= 1) {
        this.depart = null;
        fin();
        return;
      }
      if (this.depart) this.depart.id = this.horloge.demander(pas);
    };
    image(0);
    this.depart = { id: this.horloge.demander(pas) };
  }

  /** Un départ est-il en cours ? */
  get enDepart(): boolean {
    return this.depart !== null;
  }

  /** Saute à la fin du mouvement en cours : le document est celui de la scène. */
  arreter(): void {
    if (!this.cours) return;
    const { id, svg, fin } = this.cours;
    this.horloge.annuler(id);
    this.cours = null;
    this.poser(svg);
    fin?.();
  }

  /** Le composant est démonté : plus aucune image. */
  detruire(): void {
    if (this.cours) this.horloge.annuler(this.cours.id);
    if (this.depart) this.horloge.annuler(this.depart.id);
    this.depart = null;
    this.cours = null;
    this.scene = null;
    this.image = null;
    this.fantomes = [];
  }

  private poser(svg: string): void {
    this.hote.innerHTML = svg;
    this.image = null;
    this.fantomes = [];
  }
}
