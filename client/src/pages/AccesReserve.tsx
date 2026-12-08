import { Lock } from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";

/**
 * « Accès réservé » : affichée par la garde des pages d'administration
 * (client/src/components/AdminGate.tsx) à un visiteur connecté dont le
 * compte n'est pas administrateur. Elle n'a pas d'adresse propre : elle
 * prend la place de la page demandée, dont l'adresse reste dans la barre.
 */
export default function AccesReserve() {
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex flex-1 items-center justify-center px-4 py-16" data-testid="acces-reserve">
        <div className="max-w-lg text-center">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Lock className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          </div>
          <h1 className="mb-3 text-2xl font-semibold">Accès réservé</h1>
          <p className="text-muted-foreground">
            Cette page fait partie de l'administration de PERFUMUM. Elle est réservée aux comptes
            administrateurs.
          </p>
          {user && (
            <p className="mt-2 text-sm text-muted-foreground">
              Vous êtes connecté{user.name ? ` sous le nom « ${user.name} »` : ""}, avec un compte qui n'a pas
              ce droit.
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild>
              <Link href="/">Retour à l'accueil</Link>
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                await logout();
                window.location.href = "/";
              }}
            >
              Se déconnecter
            </Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
