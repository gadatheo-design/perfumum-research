/**
 * Lot R4 : la grammaire des figures du site. Toute la convention visuelle est ici : aucune figure
 * n'écrit une couleur, un trait ou une taille ailleurs (server/dessin-grammaire.test.ts).
 */
export * from "./teintes";
export * from "./traits";
export * from "./tailles";
export * from "./spec";
export * from "./etat";
export * from "./portrait";
export * from "./frise";
export * from "./export";
export * from "./legende";
export * from "./assembler";
export * from "./relations";
export * from "./graphe";
export { echapper, empreinteCourte, dateDInstantane } from "./svg";
export * from "./corolle";
export * from "./corolleVue";
