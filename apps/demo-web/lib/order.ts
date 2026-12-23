export const statuses = ["Processing", "Shipped", "Delivered"] as const;

export type Order = {
  id: string;
  customer: string;
  status: (typeof statuses)[number];
  total: string;
  items: string[];
};
