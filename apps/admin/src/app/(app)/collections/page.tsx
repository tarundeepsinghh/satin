"use client";

import { collectionSchema, slugify } from "@satin/shared";
import { FolderOpen, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ConfirmButton, FormDialog } from "@/components/form-dialog";
import { SeoFields, UploadButton } from "@/components/image-editor";
import { Empty, Field, fieldErrors, PageHeader } from "@/components/kit";
import { useMe } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { imgUrl, useCollections, useInvalidateSite } from "@/lib/catalog";
import type { CatalogImage, Collection } from "@/lib/types";

function CollectionDialog({ open, onOpenChange, collection }: { open: boolean; onOpenChange: (o: boolean) => void; collection: Collection | null }) {
  const invalidate = useInvalidateSite();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [cover, setCover] = useState<CatalogImage | null>(null);
  const [featured, setFeatured] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [seo, setSeo] = useState({ title: "", description: "" });
  const [summary, setSummary] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(collection?.name ?? "");
    setSlug(collection?.slug ?? "");
    setSummary(collection?.summary ?? "");
    setCover(collection?.cover ?? null);
    setFeatured(collection?.featured ?? false);
    setHidden(collection?.hidden ?? false);
    setSeo({ title: collection?.seo.title ?? "", description: collection?.seo.description ?? "" });
  }, [open, collection]);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={collection ? `Edit ${collection.name}` : "New collection"}
      submitLabel={collection ? "Save" : "Add collection"}
      onSubmit={(form) => {
        const parsed = collectionSchema.safeParse({
          name, slug, summary, cover, featured, hidden, seo,
          numeral: form.get("numeral"), description: form.get("description") ?? "", sortOrder: Number(form.get("sortOrder")) || 0,
        });
        if (!parsed.success) return fieldErrors(parsed.error.issues);
        const req = collection ? api.patch(`/collections/${collection.id}`, parsed.data) : api.post("/collections", parsed.data);
        return req.then(() => {
          invalidate();
          toast.success("Saved. Publish to put it on the website.");
        });
      }}
    >
      {(errors) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={errors.name}>
            <Input value={name} onChange={(e) => { setName(e.target.value); if (!collection) setSlug(slugify(e.target.value)); }} required />
          </Field>
          <Field label="Web address" hint={`/collections/${slug || "…"}`} error={errors.slug}>
            <Input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
          </Field>
          <Field label="Summary" error={errors.summary} className="sm:col-span-2">
            <Input value={summary} onChange={(e) => setSummary(e.target.value)} />
          </Field>
          <Field label="Introduction" hint="Shown at the top of the collection page" className="sm:col-span-2">
            <Textarea name="description" defaultValue={collection?.description ?? ""} />
          </Field>
          <Field label="Chapter numeral" hint="e.g. I, II, III" error={errors.numeral}>
            <Input name="numeral" defaultValue={collection?.numeral ?? ""} maxLength={10} />
          </Field>
          <Field label="Order" hint="Lower numbers come first">
            <Input name="sortOrder" type="number" min={0} defaultValue={collection?.sortOrder ?? 100} />
          </Field>
          <div className="space-y-2 sm:col-span-2">
            <p className="text-sm font-medium">Cover photo</p>
            <div className="flex items-center gap-3">
              {cover ? (
                <span className="relative">
                  <img src={imgUrl(cover.src)} alt="" className="h-24 w-18 rounded-md object-cover" />
                  <button type="button" className="absolute -top-2 -right-2 rounded-full border bg-background p-0.5" onClick={() => setCover(null)} aria-label="Remove cover">
                    <X className="size-3" />
                  </button>
                </span>
              ) : (
                <span className="grid h-24 w-18 place-items-center rounded-md bg-muted text-muted-foreground"><FolderOpen className="size-5" /></span>
              )}
              <UploadButton label={cover ? "Replace" : "Upload"} onUploaded={([src]) => setCover({ src: src!, alt: `${name} by Satin by Sukhmani` })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={featured} onCheckedChange={(v) => setFeatured(Boolean(v))} /> Featured</label>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={!hidden} onCheckedChange={(v) => setHidden(!v)} /> Show on the website</label>
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium">Search engines (SEO)</p>
            <SeoFields title={seo.title} description={seo.description} fallbackTitle={name || "Collection"} fallbackDescription={summary || "Summary"} path={`/collections/${slug}`} onChange={setSeo} />
          </div>
        </div>
      )}
    </FormDialog>
  );
}

export default function CollectionsPage() {
  const { data, isLoading } = useCollections();
  const { data: me } = useMe();
  const invalidate = useInvalidateSite();
  const [editing, setEditing] = useState<Collection | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <PageHeader
        title="Collections"
        description="The chapters products are grouped into."
        actions={<Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> New collection</Button>}
      />
      {isLoading && <Skeleton className="h-64 rounded-xl" />}
      {data?.length === 0 && <Empty title="No collections yet" />}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((c) => (
          <div key={c.id} className="flex gap-3 rounded-xl border bg-card p-3">
            {c.cover ? (
              <img src={imgUrl(c.cover.src)} alt="" className="h-28 w-20 shrink-0 rounded-md object-cover" />
            ) : (
              <span className="grid h-28 w-20 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"><FolderOpen className="size-5" /></span>
            )}
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="font-heading text-lg leading-tight">{c.numeral && <span className="text-muted-foreground">{c.numeral} · </span>}{c.name}</p>
              <p className="line-clamp-2 text-xs text-muted-foreground">{c.summary}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {c.hidden && <Badge variant="outline">Hidden</Badge>}
                {c.featured && <Badge variant="secondary">Featured</Badge>}
              </div>
              <div className="mt-auto flex items-center gap-1 pt-2">
                <Button variant="link" size="sm" className="px-0" render={<Link href={`/products/?collection=${c.id}`} />}>
                  {c.productCount ?? 0} product{c.productCount === 1 ? "" : "s"}
                </Button>
                <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label={`Edit ${c.name}`} onClick={() => { setEditing(c); setOpen(true); }}><Pencil /></Button>
                {me?.role === "OWNER" && (
                  <ConfirmButton
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${c.name}`}
                    title={`Delete ${c.name}?`}
                    description={c.productCount ? "Move or delete its products first." : "This can't be undone."}
                    onConfirm={() => api.del(`/collections/${c.id}`).then(() => { invalidate(); toast.success("Collection deleted"); })}
                  >
                    <Trash2 />
                  </ConfirmButton>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      <CollectionDialog open={open} onOpenChange={setOpen} collection={editing} />
    </>
  );
}
