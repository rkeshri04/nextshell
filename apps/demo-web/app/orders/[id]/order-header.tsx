"use client";

import { NativeHeader, useRouter } from "@nextshell/web";

export function OrderHeader({ id, nextId }: { id: string; nextId?: string }) {
  const router = useRouter();
  const next = nextId && {
    label: "Next order",
    icon: "chevron.down",
    onPress: () => router.push(`/orders/${nextId}`, { nativeTitle: `Order ${nextId}` }),
  };
  const edit = {
    label: "Edit",
    icon: "pencil",
    onPress: () => router.push(`/orders/${id}/edit`, { nativeTitle: `Edit order ${id}` }),
  };
  return <NativeHeader title={`Order ${id}`} actions={next ? [edit, next] : [edit]} />;
}
