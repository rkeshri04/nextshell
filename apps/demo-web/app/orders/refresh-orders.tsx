"use client";

import { useBroadcast, useRouter } from "@nextshell/web";

/** Loads this page's data again after an order was saved in a sheet. */
export function RefreshOrders() {
  const router = useRouter();
  useBroadcast("orders", () => router.refresh());
  return null;
}
