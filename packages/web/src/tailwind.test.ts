import postcss from "postcss";
import { compile } from "tailwindcss";
import tailwind3 from "tailwindcss3";
import { expect, test } from "vitest";
import nextshell from "./tailwind";

const rule =
  /\.native\\:hidden:is\(\[data-native\], \[data-native\] \*\)\s*{\s*display: none;?\s*}/;

test("native: works with Tailwind 3", async () => {
  const content = [{ raw: '<nav class="native:hidden">' }];
  const { css } = await postcss([tailwind3({ content, plugins: [nextshell] })]).process(
    "@tailwind utilities",
    { from: undefined },
  );
  expect(css).toMatch(rule);
});

test("native: works with Tailwind 4", async () => {
  const { build } = await compile('@tailwind utilities; @plugin "@nextshell/web/tailwind";', {
    loadModule: async (path) => ({ path, base: "", module: nextshell }),
  });
  expect(build(["native:hidden"])).toMatch(rule);
});
