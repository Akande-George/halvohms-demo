"use client";

import { useState } from "react";
import { CheckCircle2, Soup, TriangleAlert, UtensilsCrossed } from "lucide-react";
import { getWardMeals, markMealSent, MEAL_TIMES, type MealPatient } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { formatTime } from "@/lib/utils/time";
import { StatusBadge } from "@/components/atoms/status-badge";
import { EmptyState } from "@/components/molecules/empty-state";
import { ErrorState } from "@/components/molecules/error-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DIET_LABEL, DIET_TONE, MEAL_LABEL } from "./cafeteria-labels";
import { DietDialog } from "./diet-dialog";

/** Each ward's patients with their diet and allergies, and which meals have gone out today. */
export function WardMealsPanel({ facilityId }: { facilityId: string }) {
  const { data, error } = useData(() => getWardMeals(facilityId), [facilityId]);
  const [editing, setEditing] = useState<MealPatient | null>(null);
  const [message, setMessage] = useState("");

  if (error) return <ErrorState error={error} />;
  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading ward meals">
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }
  if (data.wards.length === 0) {
    return (
      <Card className="shadow-soft ring-border">
        <EmptyState icon={Soup} title="No patients on the wards">
          Admitted patients and their diets appear here.
        </EmptyState>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      <Card className="shadow-soft flex-row flex-wrap items-center gap-2 p-4 ring-border">
        <span className="mr-1 text-sm font-medium">Cook for all wards:</span>
        {Object.entries(data.totals).map(([diet, count]) => (
          <StatusBadge key={diet} tone={DIET_TONE[diet as keyof typeof DIET_TONE]}>
            {count} {DIET_LABEL[diet as keyof typeof DIET_LABEL].toLowerCase()}
          </StatusBadge>
        ))}
      </Card>
      {message && (
        <p role="alert" className="rounded-lg bg-destructive-tint px-3 py-2 text-sm text-destructive-foreground">
          {message}
        </p>
      )}
      {data.wards.map((w) => (
        <Card key={w.ward.id} className="shadow-soft gap-3 p-5 ring-border">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">{w.ward.name}</h2>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {Object.entries(w.counts).map(([diet, count]) => (
                  <StatusBadge key={diet} tone={DIET_TONE[diet as keyof typeof DIET_TONE]}>
                    {count} {DIET_LABEL[diet as keyof typeof DIET_LABEL].toLowerCase()}
                  </StatusBadge>
                ))}
              </div>
            </div>
            <ul className="flex flex-wrap gap-2" aria-label={`Meals for ${w.ward.name} today`}>
              {MEAL_TIMES.map((meal) => {
                const sent = w.sent[meal];
                return (
                  <li key={meal}>
                    {sent ? (
                      <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-success-tint px-2.5 text-sm text-success-foreground">
                        <CheckCircle2 aria-hidden className="size-4" /> {MEAL_LABEL[meal]} sent {formatTime(sent.sentAt)}
                      </span>
                    ) : data.can.markSent ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setMessage("");
                          try {
                            markMealSent(w.ward.id, meal);
                          } catch (e) {
                            setMessage((e as Error).message);
                          }
                        }}
                      >
                        Mark {MEAL_LABEL[meal].toLowerCase()} sent
                      </Button>
                    ) : (
                      <span className="inline-flex h-8 items-center rounded-lg bg-muted px-2.5 text-sm text-muted-foreground">{MEAL_LABEL[meal]} not yet sent</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          <ul className="divide-y">
            {w.patients.map((p) => (
              <li key={p.encounterId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="w-16 shrink-0 font-mono text-xs text-muted-foreground">{p.bed}</span>
                <span className="min-w-32 flex-1 text-sm font-medium">{p.name}</span>
                {p.allergies.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-destructive-foreground">
                    <TriangleAlert aria-hidden className="size-3.5" /> Allergy: {p.allergies.join(", ")}
                  </span>
                )}
                <span className="flex items-center gap-2">
                  <StatusBadge tone={DIET_TONE[p.diet]}>{DIET_LABEL[p.diet]}</StatusBadge>
                  {p.dietDefault && <span className="text-xs text-muted-foreground">(not ordered)</span>}
                  {p.note && <span className="text-xs text-muted-foreground">{p.note}</span>}
                </span>
                {data.can.orderDiet && (
                  <Button variant="ghost" size="sm" onClick={() => setEditing(p)}>
                    <UtensilsCrossed aria-hidden /> Change diet
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ))}
      <DietDialog patient={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
