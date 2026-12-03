/**
 * Administration — État des services.
 *
 * Dit, pour chaque service dont dépend une fonction du site, quel
 * fournisseur est choisi et s'il marche : modèle de langage, génération
 * d'images, notifications, stockage des fichiers, cartes, géocodage.
 * Lecture seule : les réglages se changent dans les variables
 * d'environnement de l'hébergeur (docs/DEPLOIEMENT.md), pas ici.
 */
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useServices, type ServiceInfo, type ServiceState } from "@/hooks/useServices";
import { MAP_TILES, mapTilesHost } from "@/lib/mapTiles";
import { Activity, CheckCircle, CircleSlash, Loader2, TriangleAlert } from "lucide-react";

const STATE_LABEL: Record<ServiceState, string> = {
  active: "Actif",
  disabled: "Désactivé",
  unconfigured: "Non configuré",
};

const STATE_CLASS: Record<ServiceState, string> = {
  active: "bg-green-500/10 text-green-700 border-green-500/30 dark:text-green-400",
  disabled: "bg-muted text-muted-foreground border-border",
  unconfigured: "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400",
};

function StateIcon({ state }: { state: ServiceState }) {
  if (state === "active") return <CheckCircle className="h-5 w-5 text-green-600" aria-hidden />;
  if (state === "unconfigured") return <TriangleAlert className="h-5 w-5 text-amber-600" aria-hidden />;
  return <CircleSlash className="h-5 w-5 text-muted-foreground" aria-hidden />;
}

function ServiceRow({ service }: { service: ServiceInfo }) {
  return (
    <li className="flex items-start gap-4 py-4" data-service={service.key} data-state={service.state}>
      <div className="mt-0.5">
        <StateIcon state={service.state} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-medium">{service.label}</h2>
          <Badge variant="outline" className={STATE_CLASS[service.state]}>
            {STATE_LABEL[service.state]}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground mt-1">{service.detail}</p>
        {service.key === "maps" && (
          <p className="text-sm text-muted-foreground mt-1">
            Fond de carte de cette construction : <code className="text-xs">{mapTilesHost()}</code>
            {MAP_TILES.isDefault ? " (défaut)" : " (VITE_MAP_TILES_URL)"}.
          </p>
        )}
      </div>
      <dl className="text-right text-xs text-muted-foreground shrink-0">
        <dt className="sr-only">Fournisseur</dt>
        <dd className="font-mono text-foreground">{service.provider}</dd>
        {service.variable && (
          <>
            <dt className="sr-only">Variable</dt>
            <dd className="font-mono mt-1">{service.variable}</dd>
          </>
        )}
      </dl>
    </li>
  );
}

export default function ServicesStatus() {
  const { data, isLoading, error } = useServices();

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-4xl">
        <Breadcrumbs customItems={[{ label: "Administration", path: "/admin" }, { label: "État des services" }]} />

        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Activity className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">État des services</h1>
          </div>
          <p className="text-muted-foreground">
            Ce dont dépendent certaines fonctions du site, et ce qui est en service sur cette installation. Une fonction
            désactivée grise ses boutons et l'annonce par un bandeau ; le reste du site fonctionne.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Fournisseurs</CardTitle>
            <CardDescription>
              {data ? (
                <>
                  Mode d'exécution : <code className="text-xs">{data.platform}</code>. Les réglages se changent dans les
                  variables d'environnement de l'hébergeur, puis par un redéploiement.
                </>
              ) : (
                "Lecture de l'état des services."
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading && (
              <div className="flex items-center gap-2 text-muted-foreground py-6">
                <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
              </div>
            )}
            {error && <p className="text-sm text-destructive py-6">État des services illisible : {error.message}</p>}
            {data && (
              <ul className="divide-y">
                {(data.services as ServiceInfo[]).map(service => (
                  <ServiceRow key={service.key} service={service} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
