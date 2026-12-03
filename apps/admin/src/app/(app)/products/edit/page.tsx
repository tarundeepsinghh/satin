"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { AVAILABILITY, productSchema, slugify, type ProductInput } from "@satin/shared";
import { ExternalLink, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/form-dialog";
import { ImageListEditor, SeoFields } from "@/components/image-editor";
import { Field, fieldErrors, NativeSelect, PageHeader } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { SITE_URL, useCollections, useInvalidateSite } from "@/lib/catalog";
import type { Product } from "@/lib/types";

const AVAILABILITY_LABEL = { "made-to-order": "Made to order", available: "Ready to ship", "sold-out": "Sold out", archived: "Archived (page kept, not for sale)" } as const;

type Form = Omit<ProductInput, "price" | "materials" | "seo"> & { price: string; materials: string; seo: { title: string; description: string } };

const EMPTY: Form = {
  slug: "", name: "", collectionId: "", summary: "", description: "", images: [], price: "", priceFrom: true, availability: "made-to-order",
  customisable: true, customisationNotes: "", materials: "", featured: false, hidden: false, sortOrder: 100, seo: { title: "", description: "" },
};

const toForm = (p: Product): Form => ({
  ...p, price: p.price ? String(p.price) : "", materials: p.materials.join(", "), customisationNotes: p.customisationNotes ?? "",
  seo: { title: p.seo.title ?? "", description: p.seo.description ?? "" },
});

function Check({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-start gap-2.5 text-sm">
      <Checkbox className="mt-0.5" checked={checked} onCheckedChange={(v) => onChange(Boolean(v))} />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

function ProductEditor() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const invalidate = useInvalidateSite();
  const { data: collections } = useCollections();
  const { data: product, isLoading } = useQuery({ queryKey: ["product", id], queryFn: () => api.get<Product>(`/products/${id}`), enabled: !!id });
  const [f, setF] = useState<Form>(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (product) {
      setF(toForm(product));
      setSlugTouched(true);
    }
  }, [product]);
  useEffect(() => {
    if (!id && !f.collectionId && collections?.[0]) setF((x) => ({ ...x, collectionId: collections[0]!.id }));
  }, [collections, id, f.collectionId]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const save = useMutation({
    mutationFn: (body: ProductInput) => (id ? api.patch<Product>(`/products/${id}`, body) : api.post<Product>("/products", body)),
    onSuccess: (p) => {
      invalidate();
      toast.success(id ? "Saved. Publish to put it on the website." : "Product added. Publish to put it on the website.");
      if (!id) router.replace(`/products/edit/?id=${p.id}`);
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = productSchema.safeParse({
      ...f,
      price: f.price.trim() ? Number(f.price.replace(/[^\d.]/g, "")) : null,
      materials: f.materials.split(",").map((m) => m.trim()).filter(Boolean),
      sortOrder: Number(f.sortOrder) || 0,
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      toast.error("Check the highlighted fields.");
      return;
    }
    setErrors({});
    save.mutate(parsed.data);
  };

  if (id && isLoading) return <Skeleton className="h-96 rounded-xl" />;

  return (
    <form onSubmit={submit} className="space-y-6 pb-24">
      <PageHeader
        title={id ? f.name || "Product" : "New product"}
        description={id ? `/designs/${f.slug}` : "Add a design to the website."}
        actions={
          <>
            {id && !f.hidden && (
              <Button variant="outline" render={<a href={`${SITE_URL}/designs/${f.slug}`} target="_blank" rel="noreferrer" />}>
                <ExternalLink /> View
              </Button>
            )}
            {id && (
              <ConfirmButton
                variant="outline"
                title="Delete this product?"
                description="It disappears from the website at the next publish. This can't be undone."
                onConfirm={async () => {
                  await api.del(`/products/${id}`);
                  invalidate();
                  toast.success("Product deleted");
                  router.push("/products/");
                }}
              >
                <Trash2 /> Delete
              </ConfirmButton>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" error={errors.name}>
                <Input value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value, slug: slugTouched ? x.slug : slugify(e.target.value) }))} required />
              </Field>
              <Field label="Web address" hint={`/designs/${f.slug || "…"}`} error={errors.slug}>
                <Input value={f.slug} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase()); }} />
              </Field>
              <Field label="Collection" error={errors.collectionId}>
                <NativeSelect value={f.collectionId} onChange={(e) => set("collectionId", e.target.value)}>
                  {collections?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Order in lists" hint="Lower numbers come first" error={errors.sortOrder}>
                <Input type="number" min={0} value={f.sortOrder} onChange={(e) => set("sortOrder", Number(e.target.value))} />
              </Field>
              <Field label="Summary" hint="One line, shown under the name" error={errors.summary} className="sm:col-span-2">
                <Input value={f.summary} maxLength={400} onChange={(e) => set("summary", e.target.value)} />
              </Field>
              <Field label="Description" hint="Shown on the design page. Blank line = new paragraph; **bold**, - lists." error={errors.description} className="sm:col-span-2">
                <Textarea className="min-h-40" value={f.description} onChange={(e) => set("description", e.target.value)} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Photos</CardTitle></CardHeader>
            <CardContent>
              <ImageListEditor value={f.images} onChange={(v) => set("images", v)} altPrefix={f.name || "Photo"} />
              {errors.images && <p className="mt-2 text-xs text-destructive">{errors.images}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Search engines (SEO)</CardTitle></CardHeader>
            <CardContent>
              <SeoFields
                title={f.seo.title}
                description={f.seo.description}
                fallbackTitle={f.name || "Product name"}
                fallbackDescription={f.summary || "Summary"}
                path={`/designs/${f.slug}`}
                onChange={(v) => set("seo", v)}
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Visibility</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Check checked={!f.hidden} onChange={(v) => set("hidden", !v)} label="Show on the website" hint="Hidden products keep their details here." />
              <Check checked={f.featured} onChange={(v) => set("featured", v)} label="Featured" hint="Shown in the homepage lookbook." />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Price & availability</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Field label="Price (₹)" hint="Leave empty to hide the price" error={errors.price}>
                <Input inputMode="numeric" value={f.price} placeholder="e.g. 45000" onChange={(e) => set("price", e.target.value)} />
              </Field>
              <Check checked={f.priceFrom} onChange={(v) => set("priceFrom", v)} label='Show as "From ₹…"' />
              <Field label="Availability">
                <NativeSelect value={f.availability} onChange={(e) => set("availability", e.target.value as Form["availability"])}>
                  {AVAILABILITY.map((a) => <option key={a} value={a}>{AVAILABILITY_LABEL[a]}</option>)}
                </NativeSelect>
              </Field>
              <Check checked={f.customisable} onChange={(v) => set("customisable", v)} label="Can be customised" />
              <Field label="Customisation note" hint="Optional. Replaces the standard note." error={errors.customisationNotes}>
                <Textarea value={f.customisationNotes ?? ""} onChange={(e) => set("customisationNotes", e.target.value)} />
              </Field>
              <Field label="Materials" hint="Comma-separated, e.g. Silk, Organza, Zari" error={errors.materials}>
                <Input value={f.materials} onChange={(e) => set("materials", e.target.value)} />
              </Field>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur lg:left-[240px]">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-2 p-3 lg:px-8">
          <Button variant="ghost" render={<Link href="/products/" />}>Back to products</Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" />} {id ? "Save changes" : "Add product"}
          </Button>
        </div>
      </div>
    </form>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <ProductEditor />
    </Suspense>
  );
}
