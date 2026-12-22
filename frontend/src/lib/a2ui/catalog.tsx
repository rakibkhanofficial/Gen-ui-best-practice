"use client";

import React from "react";
import { z } from "zod";
import {
  createCatalog,
  type CatalogDefinitions,
  type CatalogRenderers,
} from "@copilotkit/a2ui-renderer";

import { SalesDashboard } from "@/components/gen-ui/SalesDashboard";
import { PlanningBoard } from "@/components/gen-ui/PlanningBoard";
import { ProductCatalogCard } from "@/components/gen-ui/ProductCatalogCard";
import { RouteDistanceCard } from "@/components/gen-ui/RouteDistanceCard";
import { CodeStudioCard } from "@/components/gen-ui/CodeStudioCard";
import { YouTubeVideoCard } from "@/components/gen-ui/YouTubeVideoCard";
import { ImageAnalysisCard } from "@/components/gen-ui/ImageAnalysisCard";
import { GoogleMapCard } from "@/components/gen-ui/GoogleMapCard";
import { MathSolverCard } from "@/components/gen-ui/MathSolverCard";
import { SiloStorageCard } from "@/components/gen-ui/SiloStorageCard";
import { HrisAttendanceCard } from "@/components/gen-ui/HrisAttendanceCard";
import { InventoryPosCard } from "@/components/gen-ui/InventoryPosCard";
import { ProductivityTelemetryCard } from "@/components/gen-ui/ProductivityTelemetryCard";

import { HYBRID_CATALOG_ID_V09 } from "./theme";

/**
 * Custom A2UI catalog definitions ONLY for specialized interactive widgets
 * that cannot be expressed with A2UI's 18 built-in Basic Catalog primitives
 * (e.g., Recharts analytics, MapLibre maps, Excalidraw canvases, Prism code
 * sandboxes, KaTeX math derivations, embedded video players, and telemetry).
 *
 * All standard UI flows — Website Links, Document Analysis, HITL Approvals,
 * Meeting Time Picker, Weather, Jobs, News, Doctors, Medicines, Agri Products,
 * Currency Converter, Flights, and Hotels — are composed purely from Google
 * A2UI's built-in Basic Catalog components (`Card`, `Column`, `Row`, `List`,
 * `Text`, `Image`, `Icon`, `Button`, `Tabs`, `Divider`, `ChoicePicker`,
 * `TextField`, `CheckBox`, `Slider`, `DateTimeInput`, `Modal`).
 */
export const customWidgetDefinitions = {
  SalesDashboardWidget: {
    description:
      "Interactive enterprise sales analytics dashboard with Recharts KPIs, revenue trends, category breakdowns, and transaction tables.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  PlanningBoardWidget: {
    description:
      "Interactive architecture and sprint planning sticky-note Kanban board.",
    props: z.object({
      data: z.record(z.unknown()),
      isLiveStreaming: z.boolean().optional(),
    }),
  },
  ProductCatalogWidget: {
    description:
      "Product specifications showcase and side-by-side comparison matrix with interactive variant selectors.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  RouteDistanceWidget: {
    description:
      "Interactive MapLibre travel route and distance visualization with multi-mode durations and waypoints.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  CodeStudioWidget: {
    description:
      "Multi-file syntax-highlighted code studio with copy controls and live HTML sandbox preview.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  YouTubeVideoWidget: {
    description:
      "YouTube video search results with interactive embedded video player.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  ImageAnalysisWidget: {
    description:
      "Visual computer-vision inspection card with color swatches, labels, and confidence bars.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  GoogleMapWidget: {
    description:
      "Interactive geospatial places map powered by MapLibre with clickable markers.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  MathSolverWidget: {
    description:
      "Step-by-step mathematical derivation card rendered with KaTeX notation.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  SiloStorageWidget: {
    description:
      "MinIO S3 object storage browser with bucket metrics, file previews, and AI analysis triggers.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  HrisAttendanceWidget: {
    description:
      "Biometric HRIS attendance analytics and Year-over-Year employee evaluation dashboard.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  InventoryPosWidget: {
    description:
      "Retail POS analytics, ABC margin analysis, demand timing predictor, and stockout runway dashboard.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
  ProductivityTelemetryWidget: {
    description:
      "Workstation productivity telemetry and payroll leakage analyzer with risk detection.",
    props: z.object({
      data: z.record(z.unknown()),
    }),
  },
} satisfies CatalogDefinitions;

export type CustomWidgetCatalog = typeof customWidgetDefinitions;

function normalizePayloadData(value: unknown): any {
  return value && typeof value === "object" ? value : {};
}

export function buildGenUIA2UICatalog(options?: {
  onTriggerQuery?: (query: string) => void;
}) {
  const triggerQuery = (query: string) => {
    options?.onTriggerQuery?.(query);
  };

  const renderers = {
    SalesDashboardWidget: ({ props }) => (
      <SalesDashboard data={normalizePayloadData(props.data)} />
    ),
    PlanningBoardWidget: ({ props }) => (
      <PlanningBoard
        data={normalizePayloadData(props.data)}
        isLiveStreaming={Boolean(props.isLiveStreaming)}
      />
    ),
    ProductCatalogWidget: ({ props, dispatch }) => (
      <ProductCatalogCard
        data={normalizePayloadData(props.data)}
        onTriggerQuery={(q: string) => {
          triggerQuery(q);
          dispatch?.({
            name: "trigger_query",
            context: { query: q },
          });
        }}
      />
    ),
    RouteDistanceWidget: ({ props }) => (
      <RouteDistanceCard data={normalizePayloadData(props.data)} />
    ),
    CodeStudioWidget: ({ props }) => (
      <CodeStudioCard data={normalizePayloadData(props.data)} />
    ),
    YouTubeVideoWidget: ({ props }) => (
      <YouTubeVideoCard data={normalizePayloadData(props.data)} />
    ),
    ImageAnalysisWidget: ({ props }) => (
      <ImageAnalysisCard data={normalizePayloadData(props.data)} />
    ),
    GoogleMapWidget: ({ props }) => (
      <GoogleMapCard data={normalizePayloadData(props.data)} />
    ),
    MathSolverWidget: ({ props }) => (
      <MathSolverCard data={normalizePayloadData(props.data)} />
    ),
    SiloStorageWidget: ({ props, dispatch }) => (
      <SiloStorageCard
        data={normalizePayloadData(props.data)}
        onTriggerQuery={(q: string) => {
          triggerQuery(q);
          dispatch?.({
            name: "trigger_query",
            context: { query: q },
          });
        }}
      />
    ),
    HrisAttendanceWidget: ({ props, dispatch }) => (
      <HrisAttendanceCard
        data={normalizePayloadData(props.data)}
        onTriggerQuery={(q: string) => {
          triggerQuery(q);
          dispatch?.({
            name: "trigger_query",
            context: { query: q },
          });
        }}
      />
    ),
    InventoryPosWidget: ({ props, dispatch }) => (
      <InventoryPosCard
        data={normalizePayloadData(props.data)}
        onTriggerQuery={(q: string) => {
          triggerQuery(q);
          dispatch?.({
            name: "trigger_query",
            context: { query: q },
          });
        }}
      />
    ),
    ProductivityTelemetryWidget: ({ props, dispatch }) => (
      <ProductivityTelemetryCard
        data={normalizePayloadData(props.data)}
        onSelectEmployee={(staffId: string) => {
          const q = `deep dive into ${staffId} workstation telemetry`;
          triggerQuery(q);
          dispatch?.({
            name: "trigger_query",
            context: { query: q, staffId },
          });
        }}
      />
    ),
  } satisfies CatalogRenderers<CustomWidgetCatalog>;

  return createCatalog(customWidgetDefinitions, renderers, {
    catalogId: HYBRID_CATALOG_ID_V09,
    includeBasicCatalog: true,
    protocolVersion: "v0.9",
  });
}

/**
 * Default singleton catalog instance used by CopilotKitProvider for schema
 * exposure and declarative A2UI rendering.
 */
export const genuiA2UICatalog = buildGenUIA2UICatalog();
