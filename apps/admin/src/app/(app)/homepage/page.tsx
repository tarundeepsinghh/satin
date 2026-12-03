"use client";

import { HOME_TEXT_FIELDS, PICK_SLOTS, type HomeTextKey } from "@satin/shared";
import { ImageOff, Loader2, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Field, PageHeader } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { imgUrl, useProducts, useSaveContent, useSiteContent } from "@/lib/catalog";
import type { Pick, ProductRow, SiteContent } from "@/lib/types";

type Picks = SiteContent["home"]["picks"];
type SlotKey = (typeof PICK_SLOTS)[number]["key"];

/** Choose a product, then one of its photos. */
function PhotoPicker({ open, onOpenChange, products, value, onPick }: {
  open: boolean; onOpenChange: (o: boolean) => void; products: ProductRow[]; value?: Pick; onPick: (p: Pick) => void;
}) {
  const [q, setQ] = useState("");
  const [slug, setSlug] = useState(value?.[0] ?? "");
  useEffect(() => { if (open) { setSlug(value?.[0] ?? ""); setQ(""); } }, [open, value]);
  const product = products.find((p) => p.slug === slug);
  const list = products.filter((p) => p.images.length && (!q || p.name.toLowerCase().includes(q.toLowerCase())));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>{product ? `Choose a photo of ${product.name}` : "Choose a product"}</DialogTitle></DialogHeader>
        {!product ? (
          <>
            <div className="relative">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input autoFocus className="pl-8" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <ul className="grid max-h-[60vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
              {list.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setSlug(p.slug)} className="w-full text-left">
                    <img src={imgUrl(p.images[0]!.src)} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-md object-cover hover:opacity-80" />
                    <span className="mt-1 block truncate text-xs">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <Button variant="link" className="self-start px-0" onClick={() => setSlug("")}>← Another product</Button>
            <ul className="grid max-h-[60vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
              {product.images.map((img, i) => {
                const current = value?.[0] === product.slug && value[1] === i + 1;
                return (
                  <li key={img.src}>
                    <button
                      type="button"
                      onClick={() => { onPick([product.slug, i + 1]); onOpenChange(false); }}
                      className={`block w-full overflow-hidden rounded-md ring-offset-2 hover:opacity-85 ${current ? "ring-2 ring-primary" : ""}`}
                    >
                      <img src={imgUrl(img.src)} alt={img.alt} className="aspect-[3/4] w-full object-cover" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Tile({ pick, products, label, onClick }: { pick: Pick; products: ProductRow[]; label: string; onClick: () => void }) {
  const p = products.find((x) => x.slug === pick[0]);
  const img = p?.images[pick[1] - 1];
  return (
    <button type="button" onClick={onClick} className="group w-full text-left">
      <span className="relative block aspect-[3/4] overflow-hidden rounded-lg border bg-muted">
        {img ? <img src={imgUrl(img.src)} alt="" className="size-full object-cover transition group-hover:scale-105" /> : (
          <span className="grid size-full place-items-center text-xs text-destructive"><ImageOff className="size-5" />Missing</span>
        )}
        <span className="absolute inset-x-0 bottom-0 bg-background/85 px-2 py-1 text-[11px]">{label}</span>
      </span>
      <span className="mt-1 block truncate text-xs text-muted-foreground">{p ? `${p.name} · #${pick[1]}` : pick[0]}</span>
    </button>
  );
}

export default function HomepagePage() {
  const { data: content, isLoading } = useSiteContent();
  const { data: products } = useProducts();
  const save = useSaveContent();
  const [picks, setPicks] = useState<Picks | null>(null);
  const [text, setText] = useState<Record<HomeTextKey, string> | null>(null);
  const [picking, setPicking] = useState<{ slot: SlotKey; index: number } | null>(null);

  useEffect(() => {
    if (content) {
      setPicks(content.home.picks);
      setText(content.home.text);
    }
  }, [content]);

  const sections = useMemo(() => [...new Set(HOME_TEXT_FIELDS.map((f) => f.section))], []);
  if (isLoading || !picks || !text || !products || !content) return <Skeleton className="h-96 rounded-xl" />;

  const slotList = (slot: SlotKey): Pick[] => (Array.isArray(picks[slot][0]) ? (picks[slot] as Pick[]) : [picks[slot] as Pick]);
  const setPick = (slot: SlotKey, index: number, value: Pick) => {
    setPicks((p) => {
      if (!p) return p;
      const cur = p[slot];
      if (!Array.isArray(cur[0])) return { ...p, [slot]: value };
      const list = [...(cur as Pick[])];
      list[index] = value;
      return { ...p, [slot]: list };
    });
  };
  const current = picking ? slotList(picking.slot)[picking.index] : undefined;

  return (
    <div className="space-y-6 pb-24">
      <PageHeader title="Homepage" description="Choose the photos and write the words on the homepage. Publish to put changes live." />

      <Card>
        <CardHeader>
          <CardTitle>Photos</CardTitle>
          <CardDescription>Click a photo to swap it. The lookbook below the photo wall lists every product marked Featured.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {PICK_SLOTS.map((slot) => (
            <div key={slot.key}>
              <p className="text-sm font-medium">{slot.label}</p>
              {"hint" in slot && <p className="text-xs text-muted-foreground">{slot.hint}</p>}
              <div className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-6">
                {slotList(slot.key).map((pk, i) => (
                  <Tile
                    key={i}
                    pick={pk}
                    products={products}
                    label={slot.key === "hero" ? ["Left", "Centre", "Right"][i]! : slot.count > 1 ? `#${i + 1}` : "Photo"}
                    onClick={() => setPicking({ slot: slot.key, index: i })}
                  />
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {sections.map((section) => (
        <Card key={section}>
          <CardHeader><CardTitle>{section}</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {HOME_TEXT_FIELDS.filter((f) => f.section === section).map((f) => (
              <Field key={f.key} label={f.label} className={"multiline" in f ? "sm:col-span-2" : undefined}>
                {"multiline" in f ? (
                  <Textarea value={text[f.key]} placeholder={f.default} onChange={(e) => setText({ ...text, [f.key]: e.target.value })} />
                ) : (
                  <Input value={text[f.key]} placeholder={f.default} onChange={(e) => setText({ ...text, [f.key]: e.target.value })} />
                )}
              </Field>
            ))}
          </CardContent>
        </Card>
      ))}

      <PhotoPicker
        open={!!picking}
        onOpenChange={(o) => !o && setPicking(null)}
        products={products}
        value={current}
        onPick={(v) => picking && setPick(picking.slot, picking.index, v)}
      />

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur lg:left-[240px]">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-2 p-3 lg:px-8">
          <Button
            variant="ghost"
            onClick={() => {
              setPicks(content.home.picks);
              setText(content.home.text);
            }}
          >
            Undo changes
          </Button>
          <Button disabled={save.isPending} onClick={() => save.mutate({ ...content, home: { picks, text } })}>
            {save.isPending && <Loader2 className="animate-spin" />} Save homepage
          </Button>
        </div>
      </div>
    </div>
  );
}
