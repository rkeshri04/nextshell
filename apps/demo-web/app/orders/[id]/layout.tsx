import Link from "next/link";
import type { ReactNode } from "react";

export default function OrderLayout({ children }: { children: ReactNode }) {
  return (
    <main>
      <nav className="web-back">
        <Link href="/">‹ Orders</Link>
      </nav>
      {children}
    </main>
  );
}
