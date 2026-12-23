import { type Order, statuses } from "./order";

export { statuses };
export type OrderInput = Pick<Order, "customer" | "status" | "total">;

const customers = [
  "Ada Park",
  "Bo Lindqvist",
  "Chidi Obi",
  "Dana Reyes",
  "Eli Novak",
  "Farah Aziz",
];

const createOrders = (): Order[] =>
  Array.from({ length: 100 }, (_, i) => ({
    id: String(1100 - i),
    customer: customers[i % customers.length] as string,
    status: statuses[(i * 7) % statuses.length] as Order["status"],
    total: `$${(18 + ((i * 37) % 240)).toFixed(2)}`,
    items: Array.from({ length: 3 + (i % 12) }, (_, n) => `Item ${n + 1}`),
  }));

// Next.js can load this file once for pages and once for actions, so they share the orders here.
// They last until the server restarts.
const store = globalThis as typeof globalThis & { demoOrders?: Order[] };
store.demoOrders ??= createOrders();
export const orders = store.demoOrders;

/** Stands in for a slow database, so loading states are visible. */
const wait = () => new Promise((resolve) => setTimeout(resolve, 400));

export async function getOrder(id: string) {
  await wait();
  return orders.find((order) => order.id === id);
}

/** Creates an order without an `id`. Returns false when there is no order with this one. */
export async function saveOrder(input: OrderInput, id?: string) {
  await wait();
  if (id === undefined) {
    orders.unshift({ ...input, id: String(Number(orders[0]?.id) + 1), items: ["Item 1"] });
    return true;
  }
  const order = orders.find((order) => order.id === id);
  if (order) Object.assign(order, input);
  return order !== undefined;
}
