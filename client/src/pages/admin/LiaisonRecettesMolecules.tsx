import { useState, useMemo } from "react";
import { useAllMolecules } from "@/hooks/useAllPages";
import { trpc } from "@/lib/trpc";
import { lireDose, MESSAGE_PONDERATION_EGALE, ponderer, verifierFormule } from "@shared/dosesRecette";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Search, Plus, Trash2, Save, AlertCircle, CheckCircle2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer, Legend } from "recharts";

interface MoleculeFormule {
  moleculeId: number;
  moleculeNom: string;
  /** Lot N4 : `null` = dose non documentée. */
  proportion: number | null;
  role: "tête" | "cœur" | "fond";
}

export default function LiaisonRecettesMolecules() {
  const [recetteSelectionnee, setRecetteSelectionnee] = useState<number | null>(null);
  const [rechercheMolecule, setRechercheMolecule] = useState("");
  const [formule, setFormule] = useState<MoleculeFormule[]>([]);
  const [filtreCategorie, setFiltreCategorie] = useState<string | null>(null);
  const [rechercheRecette, setRechercheRecette] = useState("");

  // Queries
  const { data: recettes, isLoading: loadingRecettes } = trpc.recettes?.list.useQuery();
  const { data: molecules, isLoading: loadingMolecules } = useAllMolecules({ fields: ["name", "family", "radarIntensity", "radarFreshness", "radarWarmth", "radarSweetness", "radarSpiciness", "radarEarthiness"] });
  const { data: liaisonsExistantes } = trpc.molecules?.getByRecette.useQuery(
    { recetteId: recetteSelectionnee! },
    { enabled: !!recetteSelectionnee }
  );

  // Mutations
  const saveLiaisons = trpc.molecules?.linkToRecette.useMutation({
    onSuccess: () => {
      toast.success("Liaisons sauvegardées avec succès !");
      setFormule([]);
    },
    onError: (error) => {
      toast.error(`Erreur : ${error.message}`);
    },
  });

  // Calculs
  // Lot N4 : une dose vide n'est pas 0 ; seules les doses renseignées comptent.
  const totalProportions = useMemo(() => {
    return formule.reduce((sum, m) => sum + (m.proportion ?? 0), 0);
  }, [formule]);

  const erreurFormule = useMemo(() => verifierFormule(formule.map((m) => m.proportion)), [formule]);
  const isValid = formule.length > 0 && erreurFormule === null;
  const ponderation = useMemo(() => ponderer(formule.map((m) => m.proportion)), [formule]);

  // Profil radar calculé
  const profilRadar = useMemo(() => {
    if (formule.length === 0 || !molecules) return null;

    const axes = ["Frais", "Floral", "Fruité", "Épicé", "Boisé", "Terreux"];
    const profil = axes.map((axe) => {
      const valeur = formule.reduce((sum, mf, index) => {
        const molecule = molecules?.find((m: any) => m.id === mf.moleculeId);
        if (!molecule) return sum;
        
        // Utiliser les valeurs radar directement depuis la molécule
        let axeValue = 50; // Valeur par défaut
        if (axe === "Frais") axeValue = molecule.radarFreshness || 50;
        else if (axe === "Floral") axeValue = molecule.radarSweetness || 50;
        else if (axe === "Fruité") axeValue = molecule.radarSweetness || 50;
        else if (axe === "Épicé") axeValue = molecule.radarSpiciness || 50;
        else if (axe === "Boisé") axeValue = molecule.radarWarmth || 50;
        else if (axe === "Terreux") axeValue = molecule.radarEarthiness || 50;
        
        // Lot N4 : poids par dose, ou poids égaux si une dose manque (dit sous le radar).
        return sum + axeValue * (ponderation.poids[index] ?? 0);
      }, 0);

      return { axis: axe, value: Math.round(valeur * 10) / 10 };
    });

    return profil;
  }, [formule, molecules, ponderation]);

  // Filtrer recettes par catégorie et recherche
  const recettesFiltrees = useMemo(() => {
    if (!recettes) return [];
    return recettes?.filter((r: any) => {
      const matchCat = !filtreCategorie || r.category === filtreCategorie;
      const matchSearch = !rechercheRecette || (r.name || '').toLowerCase().includes(rechercheRecette.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [recettes, filtreCategorie, rechercheRecette]);

  // Stats de couverture par catégorie
  const statsCategories = useMemo(() => {
    if (!recettes) return {};
    const cats: Record<string, { total: number; linked: number }> = {};
    recettes?.forEach((r: any) => {
      const cat = r.category || 'unknown';
      if (!cats[cat]) cats[cat] = { total: 0, linked: 0 };
      cats[cat].total++;
      if ((r.moleculeCount || 0) > 0) cats[cat].linked++;
    });
    return cats;
  }, [recettes]);

  // Filtrer molécules
  const moleculesFiltrees = useMemo(() => {
    if (!molecules) return [];
    return molecules?.filter((m) =>
      m.name.toLowerCase().includes(rechercheMolecule.toLowerCase())
    );
  }, [molecules, rechercheMolecule]);

  // Handlers
  const ajouterMolecule = (moleculeId: number) => {
    const molecule = molecules?.find((m: any) => m.id === moleculeId);
    if (!molecule) return;

    if (formule.some((m) => m.moleculeId === moleculeId)) {
      toast.error("Cette molécule est déjà dans la formule");
      return;
    }

    setFormule([
      ...formule,
      {
        moleculeId: molecule.id,
        moleculeNom: molecule.name,
        proportion: null,
        role: "cœur",
      },
    ]);
    setRechercheMolecule("");
  };

  const retirerMolecule = (moleculeId: number) => {
    setFormule(formule.filter((m) => m.moleculeId !== moleculeId));
  };

  const modifierProportion = (moleculeId: number, proportion: number | null) => {
    setFormule(
      formule.map((m) =>
        m.moleculeId === moleculeId
          ? { ...m, proportion: proportion === null ? null : Math.max(0, Math.min(100, proportion)) }
          : m
      )
    );
  };

  const modifierRole = (moleculeId: number, role: "tête" | "cœur" | "fond") => {
    setFormule(formule.map((m) => (m.moleculeId === moleculeId ? { ...m, role } : m)));
  };

  const sauvegarder = () => {
    if (!recetteSelectionnee) {
      toast.error("Veuillez sélectionner une recette");
      return;
    }

    if (!isValid) {
      toast.error(erreurFormule ?? "La formule est vide");
      return;
    }

    saveLiaisons.mutate({
      recetteId: recetteSelectionnee,
      molecules: formule.map((m) => ({
        moleculeId: m.moleculeId,
        proportion: m.proportion,
        role: m.role,
      })),
    });
  };

  const chargerLiaisons = () => {
    if (!liaisonsExistantes || liaisonsExistantes?.length === 0) {
      setFormule([]);
      return;
    }

    setFormule(
      liaisonsExistantes?.map((l: any) => ({
        moleculeId: l.id,
        moleculeNom: l.name,
        proportion: lireDose(l.proportion),
        role: (l.role as "tête" | "cœur" | "fond") || "cœur",
      }))
    );
  };

  return (
    <div className="container mx-auto py-8 space-y-6">
      <div>
        <h1 className="text-4xl font-bold mb-2">Liaison Recettes-Molécules</h1>
        <p className="text-muted-foreground">
          Associez des molécules à une recette avec proportions et rôles olfactifs
        </p>
      </div>

      {/* Sélection recette */}
      <Card>
        <CardHeader>
          <CardTitle>1. Sélectionner une recette</CardTitle>
          <CardDescription>Filtrez par catégorie pour cibler les recettes cigarillos / tabac non encore liées</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Filtres rapides par catégorie */}
          <div className="flex flex-wrap gap-2">
            <Button
              variant={filtreCategorie === null ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFiltreCategorie(null)}
            >
              Toutes ({recettes?.length || 0})
            </Button>
            {Object.entries(statsCategories)
              .sort((a, b) => b[1].total - a[1].total)
              .map(([cat, stats]) => (
                <Button
                  key={cat}
                  variant={filtreCategorie === cat ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setFiltreCategorie(filtreCategorie === cat ? null : cat)}
                  className="gap-1.5"
                >
                  {cat}
                  <Badge
                    variant="secondary"
                    className={`text-xs px-1.5 py-0 ${
                      stats.linked === stats.total
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                        : stats.linked === 0
                        ? 'bg-red-500/20 text-red-700 dark:text-red-400'
                        : 'bg-amber-500/20 text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {stats.linked}/{stats.total}
                  </Badge>
                </Button>
              ))
            }
          </div>

          {/* Recherche dans la catégorie */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher une recette par nom..."
              value={rechercheRecette}
              onChange={(e) => setRechercheRecette(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="space-y-2">
            <Label>Recette ({recettesFiltrees.length} résultat{recettesFiltrees.length !== 1 ? 's' : ''})</Label>
            <Select
              value={recetteSelectionnee?.toString() || ""}
              onValueChange={(value) => {
                setRecetteSelectionnee(parseInt(value));
                setFormule([]);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choisir une recette..." />
              </SelectTrigger>
              <SelectContent>
                {recettesFiltrees.length === 0 ? (
                  <div className="py-4 px-3 text-sm text-muted-foreground text-center">
                    {rechercheRecette
                      ? `Aucune recette contenant "${rechercheRecette}"`
                      : 'Aucune recette dans cette catégorie'}
                  </div>
                ) : (
                  recettesFiltrees.map((r: any) => (
                    <SelectItem key={r.id} value={r.id.toString()}>
                      {(r.moleculeCount || 0) > 0 ? '\u2705 ' : '\u2b1c '}{r.name}{r.category ? ` (${r.category})` : ''}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          {recetteSelectionnee && liaisonsExistantes && liaisonsExistantes?.length > 0 && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Cette recette a déjà {liaisonsExistantes?.length} molécule(s) liée(s).{" "}
                <Button variant="link" className="p-0 h-auto" onClick={chargerLiaisons}>
                  Charger les liaisons existantes
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Ajout molécules */}
      {recetteSelectionnee && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>2. Ajouter des molécules</CardTitle>
              <CardDescription>Recherchez et ajoutez des molécules à la formule</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Rechercher une molécule</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Nom de la molécule..."
                    value={rechercheMolecule}
                    onChange={(e) => setRechercheMolecule(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {rechercheMolecule && (
                <div className="border rounded-lg p-4 max-h-60 overflow-y-auto space-y-2">
                  {moleculesFiltrees.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucune molécule trouvée</p>
                  ) : (
                    moleculesFiltrees.slice(0, 10).map((m: any) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between p-2 hover:bg-accent rounded-lg cursor-pointer"
                        onClick={() => ajouterMolecule(m.id)}
                      >
                        <div>
                          <p className="font-medium">{m.name}</p>
                          <p className="text-xs text-muted-foreground">{m.family}</p>
                        </div>
                        <Button size="sm" variant="ghost">
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Liste formule */}
          <Card>
            <CardHeader>
              <CardTitle>3. Composer la formule</CardTitle>
              <CardDescription>
                Ajustez les proportions et rôles olfactifs (toutes renseignées : 100 % ; vides : dose non documentée)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {formule.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Aucune molécule ajoutée. Recherchez et ajoutez des molécules ci-dessus.
                </p>
              ) : (
                <>
                  <div className="space-y-3">
                    {formule.map((m) => (
                      <div key={m.moleculeId} className="border rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <p className="font-medium">{m.moleculeNom}</p>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => retirerMolecule(m.moleculeId)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>Proportion (%)</Label>
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={m.proportion ?? ""}
                              placeholder="non documentée"
                              onChange={(e) => modifierProportion(m.moleculeId, lireDose(e.target.value))}
                            />
                          </div>

                          <div className="space-y-2">
                            <Label>Rôle olfactif</Label>
                            <Select
                              value={m.role}
                              onValueChange={(value) =>
                                modifierRole(m.moleculeId, value as "tête" | "cœur" | "fond")
                              }
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="tête">Note de tête</SelectItem>
                                <SelectItem value="cœur">Note de cœur</SelectItem>
                                <SelectItem value="fond">Note de fond</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Validation */}
                  <Alert variant={isValid ? "default" : "destructive"}>
                    {isValid ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <AlertCircle className="h-4 w-4" />
                    )}
                    <AlertDescription>
                      Total des proportions : <strong>{(totalProportions).toFixed(1)}%</strong>
                      {isValid ? " ✓ Formule valide" : ` ✗ ${erreurFormule ?? "Formule vide"}`}
                    </AlertDescription>
                  </Alert>

                  <Button
                    onClick={sauvegarder}
                    disabled={!isValid || saveLiaisons.isPending}
                    className="w-full"
                  >
                    <Save className="h-4 w-4 mr-2" />
                    Sauvegarder la formule
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          {/* Profil radar */}
          {profilRadar && formule.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>4. Profil radar calculé</CardTitle>
                <CardDescription>Visualisation du profil olfactif résultant{ponderation.egale ? ` — ${MESSAGE_PONDERATION_EGALE}` : ""}</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <RadarChart data={profilRadar}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="axis" />
                    <PolarRadiusAxis angle={90} domain={[0, 10]} />
                    <Radar
                      name="Profil calculé"
                      dataKey="value"
                      stroke="hsl(var(--primary))"
                      fill="hsl(var(--primary))"
                      fillOpacity={0.6}
                    />
                    <Legend />
                  </RadarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
