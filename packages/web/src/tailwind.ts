type PluginApi = { addVariant(name: string, selector: string): void };

/**
 * Tailwind plugin for the `native:` variant, which only applies inside the app. Works with Tailwind 3
 * and 4. It counts for more than a plain class, so `native:hidden` also wins from `md:flex`.
 */
export default function nextshell({ addVariant }: PluginApi) {
  addVariant("native", "&:is([data-native], [data-native] *)");
}
