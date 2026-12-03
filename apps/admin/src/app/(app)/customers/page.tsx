"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CustomerDialog } from "@/components/customer-dialog";
import { Empty, PageHeader } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, qs } from "@/lib/api";
import type { Customer } from "@/lib/types";

export default function CustomersPage() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const { data, isLoading } = useQuery({
    queryKey: ["customers", term],
    queryFn: () => api.get<Customer[]>(`/customers${qs({ q: term })}`),
    placeholderData: (prev) => prev,
  });

  return (
    <>
      <PageHeader
        title="Customers"
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New customer
          </Button>
        }
      />
      <div className="relative mb-4 max-w-sm">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-8" placeholder="Search name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {isLoading && <Skeleton className="h-64 rounded-xl" />}
      {data?.length === 0 && <Empty title={term ? "No customers match" : "No customers yet"} />}
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((c) => (
          <Link key={c.id} href={`/customers/view/?id=${c.id}`} className="flex items-center gap-3 rounded-xl border bg-card p-3 hover:bg-muted">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary font-heading text-lg text-secondary-foreground">
              {c.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{c.name}</p>
              <p className="truncate text-xs text-muted-foreground">{[c.phone, [c.city, c.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "—"}</p>
            </div>
            <span className="text-xs text-muted-foreground">
              {c.orderCount ?? 0} order{c.orderCount === 1 ? "" : "s"}
            </span>
          </Link>
        ))}
      </div>
      <CustomerDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
