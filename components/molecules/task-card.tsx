import { MapPin, Sparkles, Truck } from "lucide-react";
import { StatusBadge } from "@/components/atoms/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

type TaskStatus = "open" | "in-progress" | "done";

/** One job for a cleaner or porter: big buttons, easy to use on a tablet. */
export function TaskCard({
  kind,
  description,
  location,
  due,
  status,
  mine,
  index = 0,
  onStart,
  onDone,
}: {
  kind: "cleaning" | "porterage";
  description: string;
  location: string;
  due: string;
  status: TaskStatus;
  mine: boolean;
  index?: number;
  onStart: () => void;
  onDone: () => void;
}) {
  const Icon = kind === "cleaning" ? Sparkles : Truck;
  return (
    <Card className={cn("rise gap-0 px-4 py-4", status === "done" && "opacity-70")} style={{ animationDelay: `${index * 40}ms` }}>
      <div className="flex items-start gap-3">
        <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-foreground">{description}</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin aria-hidden className="size-3.5" /> {location}
          </p>
          <p className="mt-1 text-xs text-faint-foreground">Due {due}</p>
        </div>
        <StatusBadge tone={status === "done" ? "ok" : status === "in-progress" ? "brand" : "warn"}>
          {status === "in-progress" ? (mine ? "You're on it" : "In progress") : status === "done" ? "Done" : "Open"}
        </StatusBadge>
      </div>
      {status !== "done" && (
        <div className="mt-4 flex gap-2">
          {status === "open" && (
            <Button className="flex-1" onClick={onStart}>
              Start
            </Button>
          )}
          <Button className="flex-1" variant={status === "open" ? "outline" : "default"} onClick={onDone}>
            Mark done
          </Button>
        </div>
      )}
    </Card>
  );
}
