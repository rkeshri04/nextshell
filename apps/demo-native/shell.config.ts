import { defineShell } from "@nextshell/native/config";

export default defineShell({
  name: "nextshell",
  url: process.env.EXPO_PUBLIC_WEB_URL ?? "http://localhost:3000",
  tabs: [
    { title: "Orders", path: "/", icon: "list.bullet" },
    { title: "Settings", path: "/settings", icon: "gear" },
  ],
  rules: [
    { path: "/about", open: "native" },
    { path: "/orders/new", open: "sheet" },
    { path: "/orders/:id/edit", open: "sheet" },
    { path: "/debug/no-header", header: false },
    { path: "/debug/full-screen", fullScreen: true },
  ],
});
