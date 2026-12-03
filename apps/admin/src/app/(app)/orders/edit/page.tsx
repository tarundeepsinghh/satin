"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/kit";
import { OrderForm } from "@/components/order-form";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { OrderDetail } from "@/lib/types";

function EditOrder() {
  const id = useSearchParams().get("id") ?? "";
  const { data } = useQuery({ queryKey: ["order", id], queryFn: () => api.get<OrderDetail>(`/orders/${id}`), enabled: !!id });
  if (!data) return <Skeleton className="h-96 rounded-xl" />;
  return (
    <>
      <PageHeader title={`Edit ${data.number}`} description={data.title} />
      <OrderForm key={data.id} order={data} />
    </>
  );
}

export default function EditOrderPage() {
  return (
    <Suspense>
      <EditOrder />
    </Suspense>
  );
}
