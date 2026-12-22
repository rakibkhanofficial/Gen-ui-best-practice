import type { Theme } from "@copilotkit/a2ui-renderer";

/**
 * Shared A2UI v0.9 theme configuration aligned with Gen UI Best Practice's
 * light/dark design tokens.
 *
 * The `@copilotkit/a2ui-renderer` built-in components read CSS custom
 * properties (`--a2ui-color-surface`, `--a2ui-color-border`,
 * `--a2ui-color-muted`, `--a2ui-color-error`, `--a2ui-primary-color`) defined
 * in `src/app/globals.css`. This theme object is also attached to `createSurface`
 * messages so renderers know the brand primary color and font stack.
 */
export const genuiA2UITheme: Theme = {
  primaryColor: "#2563eb",
  font: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
};

export const BASIC_CATALOG_ID_V09 =
  "https://a2ui.org/specification/v0_9/basic_catalog.json";

export const HYBRID_CATALOG_ID_V09 = "genui://a2ui-hybrid-catalog";
