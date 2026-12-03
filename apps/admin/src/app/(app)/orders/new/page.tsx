"use client";

import { PageHeader } from "@/components/kit";
import { OrderForm } from "@/components/order-form";

export default function NewOrderPage() {
  return (
    <>
      <PageHeader title="New order" description="Reminders are created automatically from the delivery date." />
      <OrderForm />
    </>
  );
}
