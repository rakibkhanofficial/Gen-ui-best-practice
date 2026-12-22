"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  A2UIProvider,
  A2UIRenderer,
  useA2UI,
  useA2UIError,
  type A2UIClientEventMessage,
} from "@copilotkit/a2ui-renderer";
import {
  Blocks,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Layers,
} from "lucide-react";
import confetti from "canvas-confetti";

import { buildGenUIA2UICatalog } from "@/lib/a2ui/catalog";
import { genuiA2UITheme } from "@/lib/a2ui/theme";
import type { A2UISurfacePayload } from "@/lib/a2ui/types";

interface A2UISurfaceCardProps {
  payload: A2UISurfacePayload;
  toolName?: string;
  onTriggerQuery?: (query: string) => void;
}

interface InnerSurfaceProps {
  payload: A2UISurfacePayload;
  onMessagesAppended: (msgs: Array<Record<string, unknown>>) => void;
  pendingPatchMessages: Array<Record<string, unknown>>;
  clearPendingPatches: () => void;
}

function A2UISurfaceInner({
  payload,
  onMessagesAppended,
  pendingPatchMessages,
  clearPendingPatches,
}: InnerSurfaceProps) {
  const { processMessages } = useA2UI();
  const a2uiError = useA2UIError();
  const appliedRef = useRef<string>("");

  // Apply initial surface messages once per surfaceId + message count signature
  useEffect(() => {
    const signature = `${payload.surfaceId}:${payload.messages.length}:${JSON.stringify(payload.messages[0] ?? {})}`;
    if (appliedRef.current === signature) return;
    appliedRef.current = signature;
    if (payload.messages.length > 0) {
      processMessages(payload.messages);
    }
  }, [payload.surfaceId, payload.messages, processMessages]);

  // Apply live bi-directional patch messages returned from backend actions
  useEffect(() => {
    if (pendingPatchMessages.length === 0) return;
    processMessages(pendingPatchMessages);
    onMessagesAppended(pendingPatchMessages);
    clearPendingPatches();
  }, [
    pendingPatchMessages,
    processMessages,
    onMessagesAppended,
    clearPendingPatches,
  ]);

  return (
    <>
      {a2uiError && (
        <div
          role="alert"
          className="mb-2 p-3 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300"
        >
          A2UI surface error: {a2uiError}
        </div>
      )}
      <A2UIRenderer
        surfaceId={payload.surfaceId}
        className="a2ui-surface-host w-full"
        loadingFallback={
          <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] animate-pulse text-xs text-slate-500">
            Rendering A2UI surface…
          </div>
        }
        fallback={
          <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] text-xs text-slate-500">
            Preparing A2UI surface…
          </div>
        }
      />
    </>
  );
}

export function A2UISurfaceCard({
  payload,
  toolName,
  onTriggerQuery,
}: A2UISurfaceCardProps) {
  const [showInspector, setShowInspector] = useState(false);
  const [copiedSpec, setCopiedSpec] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pendingPatches, setPendingPatches] = useState<
    Array<Record<string, unknown>>
  >([]);
  const [historyMessages, setHistoryMessages] = useState<
    Array<Record<string, unknown>>
  >(payload.messages);

  useEffect(() => {
    setHistoryMessages(payload.messages);
  }, [payload.messages]);

  const showToast = useCallback((msg: string) => {
    setFeedback(msg);
    setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Build catalog wired to chat query trigger (memoized per callback)
  const catalog = useMemo(
    () =>
      buildGenUIA2UICatalog({
        onTriggerQuery: (query: string) => onTriggerQuery?.(query),
      }),
    [onTriggerQuery]
  );

  // Bi-directional A2UI userAction handler
  const handleAction = useCallback(
    async (event: A2UIClientEventMessage) => {
      const action = event.userAction;
      if (!action) return;

      const name = action.name;
      const ctx = (action.context ?? {}) as Record<string, unknown>;

      // Client-side immediate actions
      if (name === "open_url") {
        const url = typeof ctx.url === "string" ? ctx.url : "";
        if (url && /^https?:\/\//i.test(url)) {
          window.open(url, "_blank", "noopener,noreferrer");
        }
        return;
      }

      if (name === "copy_text") {
        const text =
          typeof ctx.text === "string"
            ? ctx.text
            : typeof ctx.url === "string"
            ? ctx.url
            : "";
        if (text) {
          try {
            await navigator.clipboard.writeText(text);
            showToast("Copied to clipboard");
          } catch {
            showToast("Unable to access clipboard");
          }
        }
        return;
      }

      if (name === "trigger_query" || name === "follow_up_query") {
        const query = typeof ctx.query === "string" ? ctx.query : "";
        if (query && onTriggerQuery) {
          onTriggerQuery(query);
        }
        return;
      }

      // Server-backed bi-directional actions -> FastAPI `/api/a2ui/action`
      if (
        name === "approve_action" ||
        name === "reject_action" ||
        name === "confirm_meeting" ||
        name === "decline_meeting" ||
        name === "reverse_currency"
      ) {
        try {
          const res = await fetch("/api/a2ui/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userAction: action,
            }),
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const data = await res.json();

          if (Array.isArray(data.messages) && data.messages.length > 0) {
            setPendingPatches(data.messages);
          }

          if (data.feedback && typeof data.feedback === "string") {
            showToast(data.feedback);
          }

          if (name === "approve_action" || name === "confirm_meeting") {
            try {
              confetti({
                particleCount: 45,
                spread: 60,
                origin: { y: 0.72 },
              });
            } catch {}
          }
        } catch (err) {
          console.error("[A2UI] Action dispatch error:", err);
          showToast("Action could not reach backend. Please retry.");
        }
        return;
      }

      // Fallback: turn unrecognized actionable events with a prompt hint into a query
      if (typeof ctx.prompt === "string" && onTriggerQuery) {
        onTriggerQuery(ctx.prompt);
      }
    },
    [onTriggerQuery, showToast]
  );

  const handleCopySpec = async () => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(historyMessages, null, 2)
      );
      setCopiedSpec(true);
      setTimeout(() => setCopiedSpec(false), 2000);
    } catch {}
  };

  const isBasic = payload.mode === "basic";

  return (
    <div
      className={
        isBasic
          ? "a2ui-wrapper a2ui-wrapper--basic w-full"
          : "a2ui-wrapper a2ui-wrapper--hybrid w-full"
      }
      data-a2ui-mode={payload.mode}
      data-a2ui-surface-id={payload.surfaceId}
    >
      {/* Subtle A2UI Protocol Metadata Bar */}
      <div className="flex items-center justify-between gap-2 mb-1.5 px-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={
              isBasic
                ? "inline-flex items-center gap-1 text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60"
                : "inline-flex items-center gap-1 text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60"
            }
          >
            {isBasic ? (
              <Blocks className="w-3 h-3" />
            ) : (
              <Layers className="w-3 h-3" />
            )}
            <span>
              A2UI {payload.protocolVersion} &bull;{" "}
              {isBasic ? "Built-in Catalog" : "Hybrid Catalog"}
            </span>
          </span>
          {payload.componentsUsed && payload.componentsUsed.length > 0 && (
            <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 hidden sm:inline truncate max-w-[360px]">
              {payload.componentsUsed.slice(0, 6).join(", ")}
              {payload.componentsUsed.length > 6 ? "…" : ""}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowInspector((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 px-1.5 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
          title="Inspect live A2UI v0.9 protocol JSON messages"
        >
          <Code2 className="w-3 h-3" />
          <span className="hidden sm:inline">Spec</span>
          {showInspector ? (
            <ChevronUp className="w-3 h-3" />
          ) : (
            <ChevronDown className="w-3 h-3" />
          )}
        </button>
      </div>

      {/* Action feedback toast */}
      {feedback && (
        <div
          role="status"
          className="mb-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-1.5"
        >
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Official Google A2UI Surface Renderer
          Note: @copilotkit/a2ui-renderer's A2UIProvider only registers basicCatalogV1 (1.0)
          alongside a custom v0.9 catalog, omitting basicCatalog (v0.9). When rendering a
          Built-in Basic Catalog surface, omit `catalog` so basicCatalog v0.9 is registered. */}
      <A2UIProvider
        key={`${payload.surfaceId}:${isBasic ? "basic" : "hybrid"}`}
        catalog={isBasic ? undefined : catalog}
        theme={genuiA2UITheme}
        onAction={handleAction}
      >
        <A2UISurfaceInner
          payload={payload}
          onMessagesAppended={(msgs) =>
            setHistoryMessages((prev) => [...prev, ...msgs])
          }
          pendingPatchMessages={pendingPatches}
          clearPendingPatches={() => setPendingPatches([])}
        />
      </A2UIProvider>

      {/* Expandable A2UI Protocol JSON Inspector */}
      {showInspector && (
        <div className="mt-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#18181b] overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.03]">
            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-600 dark:text-zinc-300">
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {toolName || payload.surfaceId}
              </span>
              <span className="text-slate-400">&bull;</span>
              <span>{payload.catalogId}</span>
            </div>
            <button
              type="button"
              onClick={handleCopySpec}
              className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:text-blue-600 cursor-pointer"
            >
              {copiedSpec ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Copy JSON
                </>
              )}
            </button>
          </div>
          <pre className="p-3 text-[11px] font-mono text-slate-700 dark:text-zinc-300 overflow-x-auto max-h-72 leading-relaxed">
            {JSON.stringify(historyMessages, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
