/**
 * Wire payload carried on SSE `genui` events alongside legacy `tool` / `data`.
 * Contains Google A2UI v0.9 protocol operations (`createSurface`,
 * `updateComponents`, `updateDataModel`, `deleteSurface`).
 */
export interface A2UISurfacePayload {
  surfaceId: string;
  protocolVersion: "v0.9" | "1.0";
  catalogId: string;
  /**
   * "basic" -> composed purely from A2UI's 18 built-in Basic Catalog components
   * "hybrid" -> built-in A2UI layout primitives wrapping a specialized custom widget
   */
  mode: "basic" | "hybrid";
  /** Component names used inside this surface (for observability / inspector UI) */
  componentsUsed?: string[];
  /** Standard A2UI v0.9 server-to-client messages */
  messages: Array<Record<string, unknown>>;
}
