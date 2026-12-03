"use client";

import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { imgUrl, uploadImage } from "@/lib/catalog";
import type { CatalogImage } from "@/lib/types";

/** Upload button: sends each chosen photo to the API, in order. */
export function UploadButton({ onUploaded, multiple, label = "Add photos" }: { onUploaded: (srcs: string[]) => void; multiple?: boolean; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files];
    setBusy(list.length);
    const done: string[] = [];
    for (const f of list) {
      try {
        done.push(await uploadImage(f));
      } catch (e) {
        toast.error(`${f.name}: ${(e as Error).message}`);
      }
      setBusy((n) => n - 1);
    }
    if (done.length) onUploaded(done);
    if (input.current) input.current.value = "";
  };
  return (
    <>
      <input ref={input} type="file" accept="image/*" multiple={multiple} hidden onChange={(e) => pick(e.target.files)} />
      <Button type="button" variant="outline" disabled={busy > 0} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} {busy ? `Uploading ${busy}…` : label}
      </Button>
    </>
  );
}

/** Ordered photo list: the first photo is the cover. Reorder, describe (alt text) or remove each. */
export function ImageListEditor({ value, onChange, altPrefix }: { value: CatalogImage[]; onChange: (v: CatalogImage[]) => void; altPrefix: string }) {
  const move = (i: number, d: number) => {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d]!, next[i]!];
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {value.length === 0 && <p className="text-sm text-muted-foreground">No photos yet. The first photo is the one shown in lists.</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {value.map((img, i) => (
          <li key={`${img.src}-${i}`} className="overflow-hidden rounded-lg border bg-card">
            <div className="relative aspect-[3/4] bg-muted">
              <img src={imgUrl(img.src)} alt="" className="size-full object-cover" />
              <span className="absolute top-1.5 left-1.5 rounded bg-background/85 px-1.5 text-xs">{i === 0 ? "Cover" : `#${i + 1}`}</span>
            </div>
            <div className="space-y-1.5 p-2">
              <Input
                className="h-7 text-xs"
                placeholder="Describe the photo"
                value={img.alt}
                onChange={(e) => onChange(value.map((v, j) => (j === i ? { ...v, alt: e.target.value } : v)))}
                aria-label={`Photo ${i + 1} description`}
              />
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier"><ArrowLeft /></Button>
                <Button type="button" variant="ghost" size="icon-sm" disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label="Move later"><ArrowRight /></Button>
                <Button type="button" variant="ghost" size="icon-sm" className="ml-auto text-destructive" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove photo"><Trash2 /></Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <UploadButton multiple onUploaded={(srcs) => onChange([...value, ...srcs.map((src, k) => ({ src, alt: `${altPrefix}${value.length + k ? `, view ${value.length + k + 1}` : ""}` }))])} />
    </div>
  );
}

/** Google-style preview with character counters for the SEO title/description. */
export function SeoFields({
  title, description, fallbackTitle, fallbackDescription, path, onChange,
}: {
  title: string; description: string; fallbackTitle: string; fallbackDescription: string; path: string;
  onChange: (v: { title: string; description: string }) => void;
}) {
  const shownTitle = title || fallbackTitle;
  const shownDesc = description || fallbackDescription;
  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-background p-3">
        <p className="truncate text-xs text-muted-foreground">satinbysukhmani.com{path}</p>
        <p className="truncate text-lg text-[#1a0dab]">{shownTitle} | Satin by Sukhmani</p>
        <p className="line-clamp-2 text-sm text-muted-foreground">{shownDesc}</p>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="flex justify-between"><span className="font-medium">Search title</span><span className={`text-xs ${title.length > 60 ? "text-destructive" : "text-muted-foreground"}`}>{title.length}/60</span></span>
        <Input value={title} maxLength={100} placeholder={fallbackTitle} onChange={(e) => onChange({ title: e.target.value, description })} />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="flex justify-between"><span className="font-medium">Search description</span><span className={`text-xs ${description.length > 160 ? "text-destructive" : "text-muted-foreground"}`}>{description.length}/160</span></span>
        <textarea
          className="min-h-20 w-full rounded-md border bg-transparent px-3 py-2 text-sm"
          value={description}
          maxLength={170}
          placeholder={fallbackDescription}
          onChange={(e) => onChange({ title, description: e.target.value })}
        />
      </label>
      <p className="text-xs text-muted-foreground">Leave empty to use the name and summary.</p>
    </div>
  );
}
