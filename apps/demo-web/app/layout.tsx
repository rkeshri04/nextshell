import { Link, NativeProvider, NativeScript } from "@nextshell/web";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "nextshell demo" };
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <NativeScript />
      </head>
      <body>
        <NativeProvider>
          <nav>
            <Link href="/">Orders</Link>
            <Link href="/settings">Settings</Link>
            <Link href="/about">About</Link>
          </nav>
          {children}
        </NativeProvider>
      </body>
    </html>
  );
}
