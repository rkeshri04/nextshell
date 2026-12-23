"use client";

import { broadcast, haptic, NativeHeader, useRouter } from "@nextshell/web";
import { type FormEvent, useRef, useState, useTransition } from "react";
import { type Order, statuses } from "../../lib/order";
import { save } from "./actions";

export function OrderForm({ order }: { order?: Order }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [isSaving, startSaving] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startSaving(async () => {
      const isSaved = await save(order?.id, data).catch(() => false);
      if (!isSaved) {
        haptic("error");
        setError("Couldn’t save. Fill in a customer and a total, then try again.");
        return;
      }
      haptic("success");
      broadcast("orders");
      router.back();
    });
  }

  return (
    <main>
      <NativeHeader
        title={order ? `Edit order ${order.id}` : "New order"}
        actions={[{ label: "Save", onPress: () => !isSaving && form.current?.requestSubmit() }]}
      />
      <form ref={form} className="form" onSubmit={handleSubmit} noValidate>
        <label>
          Customer
          <input name="customer" defaultValue={order?.customer} autoComplete="name" />
        </label>
        <label>
          Total
          <input name="total" defaultValue={order?.total.slice(1)} inputMode="decimal" />
        </label>
        <label>
          Status
          <select name="status" defaultValue={order?.status}>
            {statuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <label>
          Notes
          <textarea name="notes" rows={8} placeholder="Not saved. Try the keyboard here." />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="browser-only" disabled={isSaving}>
          Save
        </button>
      </form>
    </main>
  );
}
