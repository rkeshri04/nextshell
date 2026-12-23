import type { NextConfig } from "next";

export default {
  transpilePackages: ["@nextshell/web", "@nextshell/protocol"],
} satisfies NextConfig;
