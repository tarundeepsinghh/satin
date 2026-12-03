"use client";

import { siteContentSchema } from "@satin/shared";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, PageHeader } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useSaveContent, useSiteContent } from "@/lib/catalog";
import type { SiteContent } from "@/lib/types";

type Site = SiteContent["site"];

export default function SitePage() {
  const { data: content } = useSiteContent();
  const save = useSaveContent();
  const [s, setS] = useState<Site | null>(null);
  const [craft, setCraft] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (content) {
      setS(content.site);
      setCraft(content.site.craft.join(", "));
    }
  }, [content]);
  if (!s || !content) return <Skeleton className="h-96 rounded-xl" />;

  const set = <K extends keyof Site>(k: K, v: Site[K]) => setS({ ...s, [k]: v });
  const setSeo = (k: keyof Site["seo"], v: string) => setS({ ...s, seo: { ...s.seo, [k]: v } });
  const err = (k: string) => errors[`site.${k}`];

  const submit = () => {
    const next = { ...content, site: { ...s, craft: craft.split(",").map((c) => c.trim()).filter(Boolean) } };
    const parsed = siteContentSchema.safeParse(next);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
      toast.error("Check the highlighted fields.");
      return;
    }
    setErrors({});
    save.mutate(parsed.data);
  };

  return (
    <div className="space-y-6 pb-24">
      <PageHeader title="Site & SEO" description="Contact details, brand lines and the defaults search engines see. Publish to put changes live." />

      <Card>
        <CardHeader><CardTitle>Brand</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <Field label="Tagline" hint="Under the logo on the homepage" error={err("tagline")}>
            <Input value={s.tagline} onChange={(e) => set("tagline", e.target.value)} />
          </Field>
          <Field label="About the label" hint="Used in the footer and when the site is shared" error={err("description")}>
            <Textarea value={s.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <Field label="Crafts" hint="Comma-separated; the scrolling list in the Craft section" error={err("craft")}>
            <Input value={craft} onChange={(e) => setCraft(e.target.value)} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Contact</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="WhatsApp number" hint="Digits with country code, e.g. 919876543210" error={err("whatsappNumber")}>
            <Input inputMode="numeric" value={s.whatsappNumber} onChange={(e) => set("whatsappNumber", e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Email" error={err("email")}>
            <Input type="email" value={s.email ?? ""} onChange={(e) => set("email", e.target.value)} />
          </Field>
          <Field label="Instagram link" error={err("instagramUrl")}>
            <Input value={s.instagramUrl ?? ""} onChange={(e) => set("instagramUrl", e.target.value)} />
          </Field>
          <Field label="Instagram handle" error={err("instagramHandle")}>
            <Input value={s.instagramHandle ?? ""} placeholder="@satinbysukhmani" onChange={(e) => set("instagramHandle", e.target.value)} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Products</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={s.showPrices} onCheckedChange={(v) => set("showPrices", Boolean(v))} /> Show prices on the website
          </label>
          <Field label="Standard customisation note" hint="Shown on every customisable design unless it has its own" error={err("defaultCustomisationNote")}>
            <Textarea value={s.defaultCustomisationNote} onChange={(e) => set("defaultCustomisationNote", e.target.value)} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Search engines (SEO)</CardTitle>
          <CardDescription>What Google shows for the homepage, and the pattern for every other page title.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="rounded-lg border bg-background p-3">
            <p className="text-xs text-muted-foreground">satinbysukhmani.com</p>
            <p className="truncate text-lg text-[#1a0dab]">{s.seo.defaultTitle}</p>
            <p className="line-clamp-2 text-sm text-muted-foreground">{s.seo.defaultDescription}</p>
          </div>
          <Field label={`Homepage title (${s.seo.defaultTitle.length}/60)`} error={err("seo.defaultTitle")}>
            <Input value={s.seo.defaultTitle} onChange={(e) => setSeo("defaultTitle", e.target.value)} />
          </Field>
          <Field label={`Homepage description (${s.seo.defaultDescription.length}/160)`} error={err("seo.defaultDescription")}>
            <Textarea value={s.seo.defaultDescription} onChange={(e) => setSeo("defaultDescription", e.target.value)} />
          </Field>
          <Field label="Page title pattern" hint='%s is replaced by the page name, e.g. "Gulnoor | Satin by Sukhmani"' error={err("seo.titleTemplate")}>
            <Input value={s.seo.titleTemplate} onChange={(e) => setSeo("titleTemplate", e.target.value)} />
          </Field>
        </CardContent>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur lg:left-[240px]">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-2 p-3 lg:px-8">
          <Button disabled={save.isPending} onClick={submit}>
            {save.isPending && <Loader2 className="animate-spin" />} Save
          </Button>
        </div>
      </div>
    </div>
  );
}
