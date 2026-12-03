/**
 * Bandeau affiché quand une fonction de la page dépend d'un service
 * indisponible sur cette installation (IA, stockage, géocodage…).
 * N'affiche rien si le service marche ou si son état n'est pas encore connu.
 *
 *   <ServiceDisabledBanner service="llm" />
 */
import { Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useService, type ServiceKey } from "@/hooks/useServices";

const TITLES: Record<ServiceKey, { disabled: string; unconfigured: string }> = {
  llm: {
    disabled: "Fonction d'IA désactivée sur cette installation",
    unconfigured: "Fonction d'IA non configurée sur cette installation",
  },
  imageGeneration: {
    disabled: "Génération d'images désactivée sur cette installation",
    unconfigured: "Génération d'images non configurée sur cette installation",
  },
  notifications: {
    disabled: "Notifications désactivées sur cette installation",
    unconfigured: "Notifications non configurées sur cette installation",
  },
  storage: {
    disabled: "Envoi de fichiers désactivé sur cette installation",
    unconfigured: "Envoi de fichiers non configuré sur cette installation",
  },
  maps: {
    disabled: "Cartes désactivées sur cette installation",
    unconfigured: "Cartes non configurées sur cette installation",
  },
  geocoding: {
    disabled: "Géocodage désactivé sur cette installation",
    unconfigured: "Géocodage non configuré sur cette installation",
  },
};

export function ServiceDisabledBanner({
  service,
  children,
  className,
}: {
  service: ServiceKey;
  /** Ce que la page ne peut plus faire, en une phrase. */
  children?: React.ReactNode;
  className?: string;
}) {
  const { available, service: info } = useService(service);
  if (available || !info) return null;

  const title = info.state === "unconfigured" ? TITLES[service].unconfigured : TITLES[service].disabled;

  return (
    <Alert className={className ?? "mb-6 border-amber-500/50 bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"} data-service-banner={service}>
      <Info />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="text-amber-900 dark:text-amber-200">
        {children ?? "Les boutons qui en dépendent sont désactivés. Le reste de la page fonctionne."}
      </AlertDescription>
    </Alert>
  );
}

export default ServiceDisabledBanner;
