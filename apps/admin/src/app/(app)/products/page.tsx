"use client";

import { useMutation } from "@tanstack/react-query";
import type { ProductBulkInput } from "@satin/shared";
import { Eye, EyeOff, ImageOff, Plus, Search, Star, StarOff, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/form-dialog";
import { Empty, NativeSelect, PageHeader } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { imgUrl, useCollections, useInvalidateSite, useProducts } from "@/lib/catalog";

const AVAILABILITY_LABEL = { "made-to-order": "Made to order", available: "Ready to ship", "sold-out": "Sold out", archived: "Archived" } as const;
const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

export default function ProductsPage() {
  const { data: products, isLoading } = useProducts();
  const { data: collections } = useCollections();
  const invalidate = useInvalidateSite();
  const [q, setQ] = useState("");
  const [collection, setCollection] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => setCollection(new URLSearchParams(window.location.search).get("collection") ?? ""), []);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (products ?? []).filter(
      (p) =>
        (!term || p.name.toLowerCase().includes(term) || p.slug.includes(term)) &&
        (!collection || p.collectionId === collection) &&
        (!status || (status === "hidden" ? p.hidden : status === "featured" ? p.featured : status === "visible" ? !p.hidden : !p.images.length)),
    );
  }, [products, q, collection, status]);

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));

  const bulk = useMutation({
    mutationFn: (body: Omit<ProductBulkInput, "ids">) => api.post<{ count: number }>("/products/bulk", { ...body, ids: [...selected] }),
    onSuccess: (res, body) => {
      const verb = { delete: "Deleted", hide: "Hid", show: "Showing", feature: "Featured", unfeature: "Unfeatured", move: "Moved" }[body.action];
      toast.success(`${verb} ${res.count} product${res.count === 1 ? "" : "s"}`);
      setSelected(new Set());
      invalidate();
    },
  });

  return (
    <>
      <PageHeader
        title="Products"
        description="Every design on the website. Changes go live when you publish."
        actions={
          <Button render={<Link href="/products/edit/" />}>
            <Plus /> New product
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <NativeSelect className="w-auto" value={collection} onChange={(e) => setCollection(e.target.value)} aria-label="Collection">
          <option value="">All collections</option>
          {collections?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </NativeSelect>
        <NativeSelect className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">Any status</option>
          <option value="visible">On the website</option>
          <option value="hidden">Hidden</option>
          <option value="featured">Featured</option>
          <option value="nophoto">No photos</option>
        </NativeSelect>
      </div>

      {selected.size > 0 && (
        <div className="sticky top-16 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2 shadow-sm">
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())} aria-label="Clear selection">
            <X /> {selected.size} selected
          </Button>
          <div className="mx-1 h-5 w-px bg-border" />
          <Button variant="outline" size="sm" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "show" })}><Eye /> Show</Button>
          <Button variant="outline" size="sm" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "hide" })}><EyeOff /> Hide</Button>
          <Button variant="outline" size="sm" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "feature" })}><Star /> Feature</Button>
          <Button variant="outline" size="sm" disabled={bulk.isPending} onClick={() => bulk.mutate({ action: "unfeature" })}><StarOff /> Unfeature</Button>
          <NativeSelect
            className="h-8 w-auto text-sm"
            value=""
            disabled={bulk.isPending}
            onChange={(e) => e.target.value && bulk.mutate({ action: "move", collectionId: e.target.value })}
            aria-label="Move to collection"
          >
            <option value="">Move to…</option>
            {collections?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </NativeSelect>
          <ConfirmButton
            variant="destructive"
            size="sm"
            className="ml-auto"
            title={`Delete ${selected.size} product${selected.size === 1 ? "" : "s"}?`}
            description="They disappear from the website at the next publish. This can't be undone."
            confirmLabel="Delete"
            onConfirm={() => bulk.mutateAsync({ action: "delete" })}
          >
            <Trash2 /> Delete
          </ConfirmButton>
        </div>
      )}

      {isLoading && <Skeleton className="h-96 rounded-xl" />}
      {products && rows.length === 0 && <Empty title={products.length ? "No products match" : "No products yet"} />}
      {rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center gap-3 border-b bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            <Checkbox checked={allSelected} indeterminate={!allSelected && rows.some((r) => selected.has(r.id))} onCheckedChange={toggleAll} aria-label="Select all" />
            <span>{rows.length} product{rows.length === 1 ? "" : "s"}</span>
          </div>
          <ul className="divide-y">
            {rows.map((p) => (
              <li key={p.id} className={`flex items-center gap-3 px-3 py-2 ${selected.has(p.id) ? "bg-secondary/40" : ""}`}>
                <Checkbox checked={selected.has(p.id)} onCheckedChange={() => toggle(p.id)} aria-label={`Select ${p.name}`} />
                <Link href={`/products/edit/?id=${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  {p.images[0] ? (
                    <img src={imgUrl(p.images[0].src)} alt="" loading="lazy" className="size-12 shrink-0 rounded-md object-cover" />
                  ) : (
                    <span className="grid size-12 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"><ImageOff className="size-4" /></span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium hover:underline">{p.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {p.collectionName} · {p.images.length} photo{p.images.length === 1 ? "" : "s"}
                    </span>
                  </span>
                </Link>
                <span className="hidden w-28 text-right text-sm sm:block">{p.price ? `${p.priceFrom ? "From " : ""}${inr(p.price)}` : "—"}</span>
                <span className="hidden w-48 flex-wrap justify-end gap-1 md:flex">
                  {p.hidden && <Badge variant="outline">Hidden</Badge>}
                  {p.featured && <Badge variant="secondary">Featured</Badge>}
                  {p.availability !== "made-to-order" && <Badge variant="outline">{AVAILABILITY_LABEL[p.availability]}</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
