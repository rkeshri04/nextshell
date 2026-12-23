"use server";

import { revalidatePath } from "next/cache";
import { type OrderInput, saveOrder, statuses } from "../../lib/orders";

/** Creates an order, or updates one when `id` is given. Returns false if something isn't filled in. */
export async function save(id: string | undefined, form: FormData): Promise<boolean> {
  const total = Number(String(form.get("total")).replace(",", "."));
  const input: OrderInput = {
    customer: String(form.get("customer") ?? "").trim(),
    status: statuses.find((status) => status === form.get("status")) ?? "Processing",
    total: `$${total.toFixed(2)}`,
  };
  if (!input.customer || !(total > 0)) return false;
  if (!(await saveOrder(input, id))) return false;
  revalidatePath("/", "layout");
  return true;
}
