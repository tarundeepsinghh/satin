import { MEASUREMENT_FIELDS } from "@satin/shared";
import { date } from "@/components/kit";
import type { MeasurementLink } from "@/lib/types";

const GROUPS = ["Upper body", "Sleeves", "Lengths", "Lower body"] as const;

/** A customer's submitted measurements, grouped the way the tutorial video measures them. */
export function MeasurementValues({ m }: { m: MeasurementLink }) {
  if (!m.values || !m.submittedAt) return <p className="text-sm text-muted-foreground">Waiting for the customer to fill this in.</p>;
  const unit = m.unit === "CM" ? "cm" : "in";
  return (
    <div className="grid gap-4">
      <p className="text-xs text-muted-foreground">
        Submitted {date(m.submittedAt, "d MMM yyyy, h:mm a")} · in {unit === "cm" ? "centimetres" : "inches"}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {GROUPS.map((g) => {
          const fields = MEASUREMENT_FIELDS.filter((f) => f.group === g && m.values?.[f.key] !== undefined);
          if (!fields.length) return null;
          return (
            <div key={g}>
              <p className="mb-1 text-xs tracking-wide text-muted-foreground uppercase">{g}</p>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
                {fields.map((f) => (
                  <div key={f.key} className="contents">
                    <dt>{f.label}</dt>
                    <dd className="text-right font-medium tabular-nums">
                      {m.values![f.key]} {unit}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })}
      </div>
      {m.customerNotes && (
        <p className="rounded-lg bg-muted p-3 text-sm">
          <span className="text-muted-foreground">Customer's note: </span>
          {m.customerNotes}
        </p>
      )}
    </div>
  );
}
