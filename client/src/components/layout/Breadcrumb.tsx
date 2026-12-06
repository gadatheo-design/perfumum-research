import { Link } from "wouter";
import { ChevronRight, Home } from "lucide-react";
import { useBreadcrumb } from "@/contexts/BreadcrumbContext";

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
}

export function Breadcrumb({ items }: BreadcrumbProps) {
  // Lot E, étape 1 bis (06.12.2026) : un seul fil d'Ariane par page, celui de l'en-tête du site.
  // Celui-ci ne s'affiche que si la page n'a pas cet en-tête (voir contexts/BreadcrumbContext.tsx).
  const { entetes } = useBreadcrumb();
  if (entetes > 0) return null;

  return (
    <nav className="flex items-center space-x-2 text-sm text-muted-foreground mb-6">
      <Link href="/" className="flex items-center hover:text-foreground transition-colors">
        <Home className="h-4 w-4" />
      </Link>
      
      {items.map((item, index) => (
        <div key={index} className="flex items-center space-x-2">
          <ChevronRight className="h-4 w-4" />
          {item.href && index !== items.length - 1 ? (
            <Link href={item.href} className="hover:text-foreground transition-colors">
              {item.label}
            </Link>
          ) : (
            <span className={index === items.length - 1 ? "text-foreground font-medium" : ""}>
              {item.label}
            </span>
          )}
        </div>
      ))}
    </nav>
  );
}
