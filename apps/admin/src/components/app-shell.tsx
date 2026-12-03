"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import {
  BarChart3, CalendarDays, CreditCard, FolderOpen, Globe, Home, LayoutDashboard, LogOut, Menu, Ruler, Scissors, Settings, Shirt,
  ShoppingBag, Users, Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CommandMenu } from "@/components/command-menu";
import { NotificationBell } from "@/components/notifications";
import { PublishButton } from "@/components/publish-button";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/calendar/", label: "Calendar", icon: CalendarDays },
  { href: "/orders/", label: "Orders", icon: ShoppingBag },
  { href: "/customers/", label: "Customers", icon: Users },
  { href: "/payments/", label: "Payments", icon: CreditCard },
  { href: "/measurements/", label: "Measurements", icon: Ruler },
  { href: "/costs/", label: "Costing", icon: Wallet },
  { href: "/karigars/", label: "Karigars", icon: Scissors },
  { href: "/reports/", label: "Reports", icon: BarChart3 },
  { href: "/settings/", label: "Settings", icon: Settings },
];

const WEBSITE_NAV = [
  { href: "/products/", label: "Products", icon: Shirt },
  { href: "/collections/", label: "Collections", icon: FolderOpen },
  { href: "/homepage/", label: "Homepage", icon: Home },
  { href: "/site/", label: "Site & SEO", icon: Globe },
];

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: () => api.get<Me>("/auth/me"), staleTime: 5 * 60_000 });
}

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 overflow-y-auto px-3 pb-6">
      {[...NAV, null, ...WEBSITE_NAV].map((item) => {
        if (!item) return <p key="web" className="mt-4 mb-1 px-3 text-[10px] tracking-[0.3em] text-sidebar-foreground/55 uppercase">Website</p>;
        const { href, label, icon: Icon } = item;
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href.replace(/\/$/, ""));
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              active ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="block px-6 py-6">
      <p className="font-heading text-2xl tracking-[0.3em] text-sidebar-foreground uppercase">Satin</p>
      <p className="mt-1 text-[10px] tracking-[0.35em] text-sidebar-foreground/60 uppercase">Atelier admin</p>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: me, isLoading } = useMe();
  const logout = useMutation({
    mutationFn: () => api.post("/auth/logout"),
    onSettled: () => (window.location.href = "/login/"),
  });

  if (isLoading || !me) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Skeleton className="h-8 w-40" />
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col bg-sidebar lg:flex">
        <Brand />
        <Nav />
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur lg:px-8">
          <Sheet>
            <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" />}>
              <Menu />
            </SheetTrigger>
            <SheetContent side="left" className="w-64 border-0 bg-sidebar p-0">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <Brand />
              <Nav />
            </SheetContent>
          </Sheet>
          <p className="font-heading text-lg tracking-[0.25em] text-primary uppercase lg:hidden">Satin</p>
          <div className="ml-auto flex items-center gap-1">
            <CommandMenu />
            <PublishButton />
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-2" />}>
                <span className="grid size-6 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                  {me.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:inline">{me.name}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-medium">{me.name}</p>
                  <p className="text-xs text-muted-foreground">{me.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => (window.location.href = "/settings/")}>
                  <Settings /> Settings
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => logout.mutate()}>
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
