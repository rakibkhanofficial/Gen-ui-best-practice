import {
  BuiltInAgent,
  CopilotRuntime,
  createCopilotRuntimeHandler,
} from "@copilotkit/runtime/v2";

const copilotRuntime = new CopilotRuntime({
  agents: {
    default: new BuiltInAgent({
      model: "google/gemini-3.5-flash-lite",
    }),
  },
  threads: {
    access: "open",
  },
  // Enable CopilotKit v2 A2UI middleware for declarative generative UI
  a2ui: {
    enabled: true,
  },
});

const handler = createCopilotRuntimeHandler({
  runtime: copilotRuntime,
  basePath: "/api/copilotkit",
});

export const GET = handler;
export const POST = handler;
