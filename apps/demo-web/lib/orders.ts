const customers = [
  "Ada Park",
  "Bo Lindqvist",
  "Chidi Obi",
  "Dana Reyes",
  "Eli Novak",
  "Farah Aziz",
];
const statuses = ["Processing", "Shipped", "Delivered"] as const;

export type Order = {
  id: string;
  customer: string;
  status: string;
  total: string;
  items: string[];
};

export const orders: Order[] = Array.from({ length: 100 }, (_, i) => ({
  id: String(1100 - i),
  customer: customers[i % customers.length] as string,
  status: statuses[(i * 7) % statuses.length] as string,
  total: `$${(18 + ((i * 37) % 240)).toFixed(2)}`,
  items: Array.from({ length: 3 + (i % 12) }, (_, n) => `Item ${n + 1}`),
}));

/** Stands in for a slow database, so loading states are visible. */
export async function getOrder(id: string) {
  await new Promise((resolve) => setTimeout(resolve, 400));
  return orders.find((order) => order.id === id);
}
