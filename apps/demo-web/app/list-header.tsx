"use client";

import { NativeHeader, useRouter } from "@nextshell/web";

export function ListHeader() {
  const router = useRouter();
  const onPress = () => router.push("/orders/new", { nativeTitle: "New order" });
  return <NativeHeader actions={[{ label: "New order", icon: "plus", onPress }]} />;
}
