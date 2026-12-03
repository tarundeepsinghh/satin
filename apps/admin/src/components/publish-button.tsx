"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow, parseISO } from "date-fns";
import { CheckCircle2, Globe, Loader2, TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import { SITE_URL } from "@/lib/catalog";
import type { PublishStatus } from "@/lib/types";

const ago = (iso?: string | null) => (iso ? formatDistanceToNow(parseISO(iso), { addSuffix: true }) : "never");

/** Header button: rebuilds the storefront with the latest products and content. */
export function PublishButton() {
  const qc = useQueryClient();
  const { data: s } = useQuery({
    queryKey: ["publish"],
    queryFn: () => api.get<PublishStatus>("/site/publish"),
    refetchInterval: (q) => (q.state.data?.state === "running" ? 4000 : 60_000),
  });
  const publish = useMutation({
    mutationFn: () => api.post<PublishStatus>("/site/publish"),
    onSuccess: (data) => {
      qc.setQueryData(["publish"], (old: PublishStatus | undefined) => ({ ...old!, ...data }));
      toast("Publishing… the website updates in a minute or two.");
    },
  });

  // Announce the end of a run once.
  const prev = useRef(s?.state);
  useEffect(() => {
    if (prev.current === "running" && s?.state === "ok") toast.success("Website updated.");
    if (prev.current === "running" && s?.state === "failed") toast.error("Publishing failed. Open Publish for details.");
    prev.current = s?.state;
  }, [s?.state]);

  if (!s) return null;
  const running = s.state === "running" || publish.isPending;

  return (
    <Popover>
      <PopoverTrigger render={<Button variant={s.pending ? "default" : "ghost"} size="sm" className="gap-1.5" />}>
        {running ? <Loader2 className="animate-spin" /> : <Globe />}
        <span className="hidden sm:inline">{running ? "Publishing…" : "Publish"}</span>
        {s.pending && !running && <span className="size-1.5 rounded-full bg-primary-foreground" aria-label="Unpublished changes" />}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 text-sm">
        <div>
          <p className="font-medium">Website</p>
          <p className="text-muted-foreground">
            {s.pending ? "You have changes that aren't on the website yet." : "The website is up to date."}
          </p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-muted-foreground">Last change</dt>
          <dd>{ago(s.changedAt)}</dd>
          <dt className="text-muted-foreground">Last published</dt>
          <dd>{ago(s.publishedAt)}</dd>
        </dl>
        {s.state === "failed" && (
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-destructive"><TriangleAlert className="size-4" /> The last publish failed</p>
            <pre className="max-h-40 overflow-auto rounded-md bg-muted p-2 text-[11px] whitespace-pre-wrap">{s.log.slice(-1500)}</pre>
          </div>
        )}
        {s.state === "ok" && !s.pending && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="size-4" /> Published {ago(s.finishedAt)}</p>
        )}
        {!s.configured && <p className="text-xs text-muted-foreground">Publishing isn&apos;t set up on this server yet (SITE_REBUILD_COMMAND).</p>}
        <div className="flex gap-2">
          <Button className="flex-1" disabled={running || !s.configured} onClick={() => publish.mutate()}>
            {running ? <Loader2 className="animate-spin" /> : <Globe />} {running ? "Publishing…" : "Publish now"}
          </Button>
          <Button variant="outline" render={<a href={SITE_URL} target="_blank" rel="noreferrer" />}>View site</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
