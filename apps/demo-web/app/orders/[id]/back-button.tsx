"use client";

import { useRouter } from "@nextshell/web";

export function BackButton() {
  const router = useRouter();
  return (
    <button type="button" className="row" onClick={() => router.back()}>
      Go back
    </button>
  );
}
