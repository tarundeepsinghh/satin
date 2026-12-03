"use client";

import { passwordChangeSchema, settingsSchema, userCreateSchema } from "@satin/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useMe } from "@/components/app-shell";
import { FormDialog, str } from "@/components/form-dialog";
import { date, Field, fieldErrors, NativeSelect, PageHeader } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { AdminUser, Settings } from "@/lib/types";

function BusinessSettings({ owner }: { owner: boolean }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["settings"], queryFn: () => api.get<Settings>("/settings") });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (body: Settings) => api.put<Settings>("/settings", body),
    onSuccess: () => {
      toast.success("Settings saved");
      void qc.invalidateQueries({ queryKey: ["settings"] });
    },
  });
  if (!data) return <Skeleton className="h-64 rounded-xl" />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-xl text-primary">Business</CardTitle>
        <CardDescription>{owner ? "Shown to customers on payment and measurement pages." : "Only the owner can change these."}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const lead = str(form, "lead").split(/[,\s]+/).filter(Boolean).map(Number);
            const parsed = settingsSchema.safeParse({
              businessName: str(form, "businessName"),
              measurementVideoUrl: str(form, "measurementVideoUrl"),
              reminderLeadDays: [...new Set(lead)].sort((a, b) => b - a),
              notifyEmail: data.notifyEmail,
            });
            if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
            setErrors({});
            save.mutate(parsed.data as Settings);
          }}
        >
          <fieldset disabled={!owner} className="grid gap-4">
            <Field label="Business name" error={errors.businessName}>
              <Input name="businessName" defaultValue={data.businessName} />
            </Field>
            <Field
              label="How-to-measure video"
              hint="A YouTube, Vimeo or direct .mp4 link. It plays at the top of every measurement form."
              error={errors.measurementVideoUrl}
            >
              <Input name="measurementVideoUrl" type="url" placeholder="https://youtu.be/…" defaultValue={data.measurementVideoUrl ?? ""} />
            </Field>
            <Field
              label="Delivery reminders (days before)"
              hint="E.g. “7, 2, 0” reminds a week before, two days before and on the day. Up to 5. Applies to orders saved from now on."
              error={errors.reminderLeadDays}
            >
              <Input name="lead" defaultValue={data.reminderLeadDays.join(", ")} />
            </Field>
            {owner && (
              <Button type="submit" className="justify-self-start" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save settings"}
              </Button>
            )}
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}

function Team({ meId }: { meId: string }) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const { data } = useQuery({ queryKey: ["users"], queryFn: () => api.get<AdminUser[]>("/users") });
  const update = useMutation({
    mutationFn: ({ id, ...body }: { id: string; active?: boolean; role?: string }) => api.patch(`/users/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });
  const create = useMutation({
    mutationFn: (body: unknown) => api.post("/users", body),
    onSuccess: () => {
      toast.success("Team member added — share their password with them privately.");
      void qc.invalidateQueries({ queryKey: ["users"] });
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="font-heading text-xl text-primary">Team</CardTitle>
          <CardDescription>Staff can manage orders and payments; only owners change settings, users and delete orders.</CardDescription>
        </div>
        <Button size="sm" onClick={() => setAdding(true)}>
          <UserPlus /> Add
        </Button>
      </CardHeader>
      <CardContent className="grid gap-2">
        {data?.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {u.name} {u.id === meId && <span className="text-xs text-muted-foreground">(you)</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {u.email} · last sign-in {u.lastLoginAt ? date(u.lastLoginAt, "d MMM") : "never"}
              </p>
            </div>
            {u.id === meId ? (
              <Badge variant="secondary">{u.role.toLowerCase()}</Badge>
            ) : (
              <>
                <NativeSelect className="w-auto" aria-label={`Role for ${u.name}`} value={u.role} onChange={(e) => update.mutate({ id: u.id, role: e.target.value })}>
                  <option value="OWNER">Owner</option>
                  <option value="STAFF">Staff</option>
                </NativeSelect>
                <Button size="sm" variant={u.active ? "outline" : "default"} onClick={() => update.mutate({ id: u.id, active: !u.active })}>
                  {u.active ? "Disable" : "Enable"}
                </Button>
              </>
            )}
          </div>
        ))}
      </CardContent>
      <FormDialog
        open={adding}
        onOpenChange={setAdding}
        title="Add a team member"
        submitLabel="Add"
        onSubmit={(form) => {
          const parsed = userCreateSchema.safeParse({ name: str(form, "name"), email: str(form, "email"), password: String(form.get("password") ?? ""), role: str(form, "role") });
          if (!parsed.success) return fieldErrors(parsed.error.issues);
          return create.mutateAsync(parsed.data);
        }}
      >
        {(errors) => (
          <>
            <Field label="Name" error={errors.name}>
              <Input name="name" autoFocus />
            </Field>
            <Field label="Email" error={errors.email}>
              <Input name="email" type="email" autoComplete="off" />
            </Field>
            <Field label="Temporary password" hint="At least 10 characters. They can change it in Settings." error={errors.password}>
              <Input name="password" type="password" autoComplete="new-password" />
            </Field>
            <Field label="Role">
              <NativeSelect name="role" defaultValue="STAFF">
                <option value="STAFF">Staff</option>
                <option value="OWNER">Owner</option>
              </NativeSelect>
            </Field>
          </>
        )}
      </FormDialog>
    </Card>
  );
}

function Password() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const change = useMutation({
    mutationFn: (body: unknown) => api.post("/auth/password", body),
    onSuccess: () => toast.success("Password changed. Other devices have been signed out."),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-xl text-primary">Your password</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const formEl = e.currentTarget;
            const form = new FormData(formEl);
            const parsed = passwordChangeSchema.safeParse({ currentPassword: String(form.get("current") ?? ""), newPassword: String(form.get("next") ?? "") });
            if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
            if (form.get("next") !== form.get("confirm")) return setErrors({ confirm: "The two new passwords don't match." });
            setErrors({});
            change.mutate(parsed.data, { onSuccess: () => formEl.reset() });
          }}
        >
          <Field label="Current password" error={errors.currentPassword}>
            <Input name="current" type="password" autoComplete="current-password" />
          </Field>
          <Field label="New password" hint="At least 10 characters" error={errors.newPassword}>
            <Input name="next" type="password" autoComplete="new-password" />
          </Field>
          <Field label="New password again" error={errors.confirm}>
            <Input name="confirm" type="password" autoComplete="new-password" />
          </Field>
          <Button type="submit" variant="outline" className="justify-self-start" disabled={change.isPending}>
            Change password
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { data: me } = useMe();
  if (!me) return null;
  const owner = me.role === "OWNER";
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-6">
          <BusinessSettings owner={owner} />
          <Password />
        </div>
        {owner && <Team meId={me.id} />}
      </div>
    </>
  );
}
