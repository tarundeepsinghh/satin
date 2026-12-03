"use client";

import { reminderSchema } from "@satin/shared";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import listPlugin from "@fullcalendar/react/list";
import classicThemePlugin from "@fullcalendar/react/themes/classic";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "@fullcalendar/react/themes/classic/palette.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Field, fieldErrors, PageHeader, STATUS_COLORS, todayIso } from "@/components/kit";
import { FormDialog, str } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, qs } from "@/lib/api";
import type { CalendarData } from "@/lib/types";
import { ORDER_STATUS_LABELS } from "@satin/shared";

export default function CalendarPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [newOn, setNewOn] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);

  useEffect(() => setMobile(window.matchMedia("(max-width: 640px)").matches), []);

  const { data } = useQuery({
    queryKey: ["calendar", range],
    queryFn: () => api.get<CalendarData>(`/orders/calendar${qs(range!)}`),
    enabled: !!range,
    placeholderData: (prev) => prev,
  });

  const events = useMemo(() => {
    if (!data) return [];
    return [
      ...data.orders.flatMap((o) => {
        const out = [];
        if (o.deliveryDate)
          out.push({
            id: `d-${o.id}`, title: `${o.number} · ${o.customerName}`, start: o.deliveryDate, allDay: true,
            color: STATUS_COLORS[o.status], url: `/orders/view/?id=${o.id}`,
            extendedProps: { tip: `Deliver: ${o.title} (${ORDER_STATUS_LABELS[o.status]})` },
          });
        if (o.eventDate && o.eventDate !== o.deliveryDate)
          out.push({
            id: `e-${o.id}`, title: `✦ Event · ${o.customerName}`, start: o.eventDate, allDay: true,
            color: "#e0a3b4", contrastColor: "#4a2a33", url: `/orders/view/?id=${o.id}`,
            extendedProps: { tip: `Customer's event for ${o.number}` },
          });
        return out;
      }),
      ...data.reminders.map((r) => ({
        id: `r-${r.id}`, title: `⏰ ${r.title}`, start: r.remindOn, allDay: true,
        color: r.doneAt ? "#d1d5db" : "#c9a227", contrastColor: r.doneAt ? "#4b5563" : "#2b1a20",
        url: r.orderId ? `/orders/view/?id=${r.orderId}` : undefined,
        extendedProps: { tip: r.notes ?? r.title },
      })),
    ];
  }, [data]);

  const addReminder = useMutation({
    mutationFn: (body: unknown) => api.post("/reminders", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["calendar"] }),
  });

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Delivery dates by status, customers' event dates and reminders. Click a day to add a reminder."
        actions={
          <Button variant="outline" onClick={() => setNewOn(todayIso())}>
            <Plus /> Reminder
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {(["CONFIRMED", "IN_PRODUCTION", "READY", "SHIPPED", "DELIVERED", "ENQUIRY"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: STATUS_COLORS[s] }} />
            {ORDER_STATUS_LABELS[s]}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#e0a3b4]" /> Customer event
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-[#c9a227]" /> Reminder
        </span>
      </div>

      <div className="satin-cal rounded-xl border bg-card p-2 sm:p-4">
        <FullCalendar
          key={mobile ? "m" : "d"}
          plugins={[dayGridPlugin, listPlugin, interactionPlugin, classicThemePlugin]}
          initialView={mobile ? "listMonth" : "dayGridMonth"}
          headerToolbar={mobile ? { start: "prev,next", center: "title", end: "today" } : { start: "prev,next today", center: "title", end: "dayGridMonth,dayGridWeek,listMonth" }}
          buttons={{ today: { text: "Today" }, dayGridMonth: { text: "Month" }, dayGridWeek: { text: "Week" }, listMonth: { text: "List" } }}
          firstDay={1}
          height="auto"
          dayMaxEvents={4}
          events={events}
          datesSet={(info) => {
            const from = format(info.start, "yyyy-MM-dd");
            const to = format(new Date(info.end.valueOf() - 1), "yyyy-MM-dd");
            setRange((r) => (r?.from === from && r?.to === to ? r : { from, to }));
          }}
          dateClick={(info) => setNewOn(info.dateStr)}
          eventClick={(info) => {
            info.jsEvent.preventDefault();
            if (info.event.url) router.push(info.event.url);
          }}
          eventDidMount={(info) => {
            const tip = info.event.extendedProps.tip as string | undefined;
            if (tip) info.el.title = tip;
          }}
        />
      </div>

      <FormDialog
        open={!!newOn}
        onOpenChange={(o) => !o && setNewOn(null)}
        title="New reminder"
        description={newOn ? `Shows up as a notification on ${format(parseISO(newOn), "d MMMM yyyy")}.` : undefined}
        submitLabel="Add reminder"
        onSubmit={(form) => {
          const parsed = reminderSchema.safeParse({ remindOn: str(form, "remindOn"), title: str(form, "title"), notes: str(form, "notes") });
          if (!parsed.success) return fieldErrors(parsed.error.issues);
          return addReminder.mutateAsync(parsed.data);
        }}
      >
        {(errors) => (
          <>
            <Field label="What to remember" error={errors.title}>
              <Input name="title" placeholder="Call Simran for trial fitting" autoFocus />
            </Field>
            <Field label="On" error={errors.remindOn}>
              <Input name="remindOn" type="date" defaultValue={newOn ?? undefined} />
            </Field>
            <Field label="Notes" error={errors.notes}>
              <Textarea name="notes" rows={3} />
            </Field>
          </>
        )}
      </FormDialog>
    </>
  );
}
