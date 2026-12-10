import { Link, useLocation } from "wouter";
import { Home, Compass, Search, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { MobileMenu } from "@/components/MobileMenu";
import { ONGLETS_MOBILES, ongletAllume, type CleOngletMobile } from "@/lib/barreMobile";
import { ancrageALEcran, memeAncrage, type AncrageALEcran } from "@/lib/ancrageEcran";

const ICONES: Record<CleOngletMobile, React.ReactNode> = {
  accueil: <Home className="h-5 w-5" />,
  decouvrir: <Compass className="h-5 w-5" />,
  rechercher: <Search className="h-5 w-5" />,
  menu: <Menu className="h-5 w-5" />,
};

/**
 * Une case de la barre, lien ou bouton. Les classes prioritaires (`p-0!`, …) remettent à zéro ce que
 * les règles tactiles du site donnent à tout lien et à tout bouton : la cible est le pavé intérieur.
 */
const CASE = "flex items-center justify-center p-0! min-w-0! min-h-0! bg-transparent border-0 rounded-xl";

/** Le pavé d'un onglet : l'icône, le libellé, et les marques de l'onglet allumé. */
function Pave({ cle, libelle, actif }: { cle: CleOngletMobile; libelle: string; actif: boolean }) {
  return (
    <motion.div
      whileTap={{ scale: 0.88 }}
      className={cn(
        "flex flex-col items-center justify-center gap-0.5 min-w-[72px] min-h-[48px] py-2 px-1 rounded-xl transition-all duration-200 cursor-pointer relative",
        "hover:bg-muted/40",
        actif && "bg-primary/8"
      )}
    >
      {/* Indicateur actif — barre épaisse en haut */}
      <AnimatePresence>
        {actif && (
          <motion.span
            key="dot"
            initial={{ opacity: 0, scaleX: 0 }}
            animate={{ opacity: 1, scaleX: 1 }}
            exit={{ opacity: 0, scaleX: 0 }}
            className="absolute top-0 left-0 right-0 h-1 rounded-b-lg bg-gradient-to-r from-primary/60 via-primary to-primary/60"
          />
        )}
      </AnimatePresence>

      <motion.div
        animate={actif ? { y: -3, scale: 1.15 } : { y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 25 }}
        className={cn(
          "p-2 rounded-lg transition-all duration-200 relative",
          actif ? "text-primary bg-primary/15 shadow-md" : "text-muted-foreground hover:text-foreground/70"
        )}
      >
        {ICONES[cle]}
        {actif && (
          <motion.span
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            className="absolute -top-1 -right-1 w-2 h-2 bg-primary rounded-full"
          />
        )}
      </motion.div>

      <span
        className={cn(
          "text-[10px] font-medium transition-all duration-200 whitespace-nowrap",
          actif ? "text-primary font-bold tracking-wide" : "text-muted-foreground"
        )}
      >
        {libelle}
      </span>
      {actif && (
        <motion.div
          layoutId="activeIndicator"
          className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1 h-1 bg-primary rounded-full"
        />
      )}
    </motion.div>
  );
}

/**
 * Où poser la barre pour qu'elle reste au bas de l'écran sur une page plus large que lui ; `null` tant que la page
 * tient dans l'écran. Sur une telle page, Chromium ancre un élément fixe à une fenêtre agrandie à la largeur de la
 * page : la barre s'étirait et passait sous l'écran (`client/src/lib/ancrageEcran.ts`).
 */
function useAncrageALEcran(): AncrageALEcran | null {
  const [ancrage, setAncrage] = useState<AncrageALEcran | null>(null);

  useEffect(() => {
    const vue = window.visualViewport;
    if (!vue) return;
    const suivre = () => {
      const suivant = ancrageALEcran({
        miseEnPage: { largeur: window.innerWidth, hauteur: window.innerHeight },
        vue: { largeur: vue.width, hauteur: vue.height, decalageGauche: vue.offsetLeft, decalageHaut: vue.offsetTop, echelle: vue.scale },
      });
      setAncrage(precedent => (memeAncrage(precedent, suivant) ? precedent : suivant));
    };
    suivre();
    // L'écran bouge dans la page (glissement, zoom), ou la page change de largeur (un contenu arrive).
    vue.addEventListener("resize", suivre);
    vue.addEventListener("scroll", suivre);
    window.addEventListener("resize", suivre);
    const observateur = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(suivre);
    observateur?.observe(document.documentElement);
    observateur?.observe(document.body);
    return () => {
      vue.removeEventListener("resize", suivre);
      vue.removeEventListener("scroll", suivre);
      window.removeEventListener("resize", suivre);
      observateur?.disconnect();
    };
  }, []);

  return ancrage;
}

/**
 * MobileBottomNav
 * Barre de navigation fixe en bas de l'écran (mobile uniquement, < lg).
 * Quatre onglets : Accueil · Découvrir · Rechercher · Menu (lot E, étape 7).
 *
 * Les onglets et la règle qui en allume un sont dans `client/src/lib/barreMobile.ts` :
 * « Découvrir » mène à la page de la rubrique et s'allume sur ses pages, d'après le plan du site ;
 * « Rechercher » ouvre la recherche globale, telle qu'elle est ; « Menu » ouvre le menu mobile
 * des sept rubriques. Aucun motif d'adresse ne s'écrit ici.
 */
export function MobileBottomNav() {
  const [location] = useLocation();
  const [isVisible, setIsVisible] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);
  const [menuOuvert, setMenuOuvert] = useState(false);
  const ancrage = useAncrageALEcran();

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      // Masquer la nav si on scroll vers le bas, afficher si on scroll vers le haut
      if (currentScrollY > lastScrollY && currentScrollY > 100) {
        setIsVisible(false);
      } else {
        setIsVisible(true);
      }
      setLastScrollY(currentScrollY);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [lastScrollY]);

  const allume = ongletAllume(location);
  const actions: Partial<Record<CleOngletMobile, () => void>> = {
    // La recherche globale est montée une fois pour tout le site (App.tsx) ; elle s'ouvre par cet événement.
    rechercher: () => window.dispatchEvent(new CustomEvent("open-global-search")),
    menu: () => setMenuOuvert(true),
  };

  return (
    <>
      <motion.nav
        aria-label="Navigation mobile"
        animate={isVisible ? { y: 0 } : { y: 100 }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        // « max-w-[100vw] » : la barre ne s'étire pas à la largeur d'une page plus large que l'écran, même avant que
        // l'ancrage soit calculé. L'ancrage la ramène ensuite au bas de l'écran, et l'y garde quand le doigt déplace la page.
        className="lg:hidden fixed bottom-0 left-0 right-0 max-w-[100vw] z-50 bg-background/95 backdrop-blur-2xl border-t border-primary/10 shadow-2xl safe-area-bottom"
        style={ancrage ? { left: ancrage.left, right: "auto", bottom: ancrage.bottom, width: ancrage.width, maxWidth: "none" } : undefined}
      >
        <div className="flex items-center justify-around h-16 px-2 max-w-2xl mx-auto">
          {ONGLETS_MOBILES.map(onglet => {
            const actif = onglet.cle === allume;
            const pave = <Pave cle={onglet.cle} libelle={onglet.libelle} actif={actif} />;
            return onglet.adresse !== undefined ? (
              <Link key={onglet.cle} href={onglet.adresse} data-onglet={onglet.cle} aria-current={actif ? "page" : undefined} className={CASE}>
                {pave}
              </Link>
            ) : (
              <button
                key={onglet.cle}
                type="button"
                data-onglet={onglet.cle}
                aria-haspopup="dialog"
                aria-expanded={onglet.cle === "menu" ? menuOuvert : undefined}
                onClick={actions[onglet.cle]}
                className={CASE}
              >
                {pave}
              </button>
            );
          })}
        </div>
      </motion.nav>

      {/* Le menu mobile des sept rubriques, ouvert par l'onglet « Menu ». */}
      <MobileMenu isOpen={menuOuvert} onClose={() => setMenuOuvert(false)} />
    </>
  );
}
