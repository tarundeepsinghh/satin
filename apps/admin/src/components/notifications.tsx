"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow, parseISO } from "date-fns";
import { Bell, BellRing } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import type { Notification } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Reminders, payments, measurements and enquiries arrive as in-app notifications.
 * Polls every minute; with permission, new ones also pop up as browser notifications while the admin is open.
 */
export function NotificationBell() {
  const router = useRouter();
  const qc = useQueryClient();
  const seen = useRef<Set<string> | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<{ items: Notification[]; unread: number }>("/notifications"),
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
  });

  useEffect(() => {
    setPermission(typeof window !== "undefined" && "Notification" in window ? window.Notification.permission : "unsupported");
  }, []);

  // Pop up browser notifications for anything new since the last poll.
  useEffect(() => {
    if (!data) return;
    const unread = data.items.filter((n) => !n.readAt);
    if (seen.current && permission === "granted") {
      for (const n of unread.filter((n) => !seen.current!.has(n.id)).slice(0, 3)) {
        const pop = new window.Notification(n.title, { body: n.body ?? undefined, tag: n.id, icon: "/icon.png" });
        pop.onclick = () => {
          window.focus();
          if (n.link) router.push(n.link);
        };
      }
    }
    seen.current = new Set(unread.map((n) => n.id));
  }, [data, permission, router]);

  const read = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const readAll = useMutation({
    mutationFn: () => api.post("/notifications/read-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const unread = data?.unread ?? 0;
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="icon" aria-label={`Notifications (${unread} unread)`} className="relative" />}>
        {unread ? <BellRing /> : <Bell />}
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-heading text-lg text-primary">Notifications</p>
          {unread > 0 && (
            <Button variant="link" size="sm" onClick={() => readAll.mutate()}>
              Mark all read
            </Button>
          )}
        </div>
        {permission === "default" && (
          <button
            className="w-full border-b bg-accent px-4 py-2 text-left text-xs text-accent-foreground hover:bg-secondary"
            onClick={async () => setPermission(await window.Notification.requestPermission())}
          >
            Turn on browser alerts for reminders and payments while the admin is open →
          </button>
        )}
        <ul className="max-h-[60vh] overflow-y-auto">
          {(data?.items ?? []).length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">You're all caught up.</li>}
          {data?.items.map((n) => (
            <li key={n.id}>
              <button
                className={cn("w-full border-b px-4 py-3 text-left hover:bg-muted", !n.readAt && "bg-accent/60")}
                onClick={() => {
                  if (!n.readAt) read.mutate(n.id);
                  if (n.link) router.push(n.link);
                }}
              >
                <div className="flex items-start gap-2">
                  {!n.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-destructive" aria-label="Unread" />}
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{n.title}</p>
                    {n.body && <p className="truncate text-xs text-muted-foreground">{n.body}</p>}
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{formatDistanceToNow(parseISO(n.createdAt), { addSuffix: true })}</p>
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
