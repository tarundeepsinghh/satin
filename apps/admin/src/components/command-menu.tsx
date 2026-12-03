"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Search, ShoppingBag, Shirt, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { api, qs } from "@/lib/api";
import { imgUrl } from "@/lib/catalog";

type Results = {
  orders: { id: string; number: string; title: string; customerName: string }[];
  customers: { id: string; name: string; phone: string | null }[];
  products: { id: string; name: string; slug: string; image: string | null }[];
};
type Item = { key: string; label: string; hint?: string; href: string; icon: React.ReactNode };

const ACTIONS: { label: string; href: string }[] = [
  { label: "New order", href: "/orders/new/" },
  { label: "New product", href: "/products/edit/" },
  { label: "Orders", href: "/orders/" },
  { label: "Calendar", href: "/calendar/" },
  { label: "Customers", href: "/customers/" },
  { label: "Payments", href: "/payments/" },
  { label: "Products", href: "/products/" },
  { label: "Collections", href: "/collections/" },
  { label: "Homepage", href: "/homepage/" },
  { label: "Site & SEO", href: "/site/" },
  { label: "Reports", href: "/reports/" },
  { label: "Karigars", href: "/karigars/" },
  { label: "Settings", href: "/settings/" },
];

/** Ctrl+K / ⌘K: jump to any order, customer, product or page. */
export function CommandMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);

  const { data } = useQuery({
    queryKey: ["search", term],
    queryFn: () => api.get<Results>(`/search${qs({ q: term })}`),
    enabled: open && term.length >= 2,
    placeholderData: (p) => p,
  });

  const items = useMemo<Item[]>(() => {
    const lower = term.toLowerCase();
    const pages = ACTIONS.filter((a) => !lower || a.label.toLowerCase().includes(lower)).map((a) => ({
      key: a.href, label: a.label, href: a.href, icon: <ArrowRight className="size-4" />,
    }));
    if (term.length < 2 || !data) return pages;
    return [
      ...data.orders.map((o) => ({ key: o.id, label: `${o.number} · ${o.title}`, hint: o.customerName, href: `/orders/view/?id=${o.id}`, icon: <ShoppingBag className="size-4" /> })),
      ...data.customers.map((c) => ({ key: c.id, label: c.name, hint: c.phone ?? undefined, href: `/customers/view/?id=${c.id}`, icon: <User className="size-4" /> })),
      ...data.products.map((p) => ({
        key: p.id, label: p.name, hint: `/designs/${p.slug}`, href: `/products/edit/?id=${p.id}`,
        icon: p.image ? <img src={imgUrl(p.image)} alt="" className="size-6 rounded object-cover" /> : <Shirt className="size-4" />,
      })),
      ...pages,
    ];
  }, [data, term]);

  const go = (item?: Item) => {
    if (!item) return;
    setOpen(false);
    setQ("");
    router.push(item.href);
  };

  return (
    <>
      <Button variant="outline" size="sm" className="hidden w-56 justify-start gap-2 text-muted-foreground md:flex" onClick={() => setOpen(true)}>
        <Search /> Search…
        <kbd className="ml-auto rounded border bg-muted px-1.5 text-[10px]">Ctrl K</kbd>
      </Button>
      <Button variant="ghost" size="icon" className="md:hidden" aria-label="Search" onClick={() => setOpen(true)}>
        <Search />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[15%] translate-y-0 gap-0 p-0 sm:max-w-lg" showCloseButton={false}>
          <DialogTitle className="sr-only">Search</DialogTitle>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 text-muted-foreground" />
            <input
              autoFocus
              className="h-12 flex-1 bg-transparent text-sm outline-none"
              placeholder="Order number, customer, product or page…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                if (e.key === "Enter") go(items[active]);
              }}
            />
          </div>
          <ul className="max-h-80 overflow-y-auto p-1.5">
            {items.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">Nothing found</li>}
            {items.map((it, i) => (
              <li key={it.key}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(it)}
                  className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm ${i === active ? "bg-muted" : ""}`}
                >
                  <span className="text-muted-foreground">{it.icon}</span>
                  <span className="min-w-0 flex-1 truncate">{it.label}</span>
                  {it.hint && <span className="truncate text-xs text-muted-foreground">{it.hint}</span>}
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
