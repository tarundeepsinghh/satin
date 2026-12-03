"use client";

import { loginSchema } from "@satin/shared";
import { useMutation } from "@tanstack/react-query";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Field } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";

function LoginForm() {
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const login = useMutation({
    mutationFn: (body: { email: string; password: string }) => api.post("/auth/login", body),
    onSuccess: () => {
      const next = params.get("next");
      // Only same-site paths, never an absolute URL from the query string.
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    },
    onError: (e: Error) => setError(e.message === "Unauthorized" ? "That email and password don't match." : e.message),
    meta: { silent: true },
  });

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
        if (!parsed.success) return setError("Enter your email and password.");
        setError(null);
        login.mutate(parsed.data);
      }}
    >
      <Field label="Email">
        <Input name="email" type="email" autoComplete="username" required autoFocus />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <Button type="submit" size="lg" disabled={login.isPending}>
        {login.isPending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-sidebar p-12 text-sidebar-foreground lg:flex">
        <p className="font-heading text-3xl tracking-[0.35em] uppercase">Satin</p>
        <div>
          <p className="font-heading text-4xl leading-tight">Every order, fitting and karigar — in one quiet place.</p>
          <p className="mt-4 text-sm text-sidebar-foreground/70">Satin by Sukhmani · atelier admin</p>
        </div>
      </section>
      <section className="grid place-items-center p-6">
        <div className="w-full max-w-sm">
          <p className="font-heading text-2xl tracking-[0.35em] text-primary uppercase lg:hidden">Satin</p>
          <h1 className="mt-6 font-heading text-3xl text-primary lg:mt-0">Welcome back</h1>
          <p className="mt-1 mb-8 text-sm text-muted-foreground">Sign in to the atelier admin.</p>
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
