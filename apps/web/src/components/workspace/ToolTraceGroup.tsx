'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronDown,
  RefreshCw,
  Copy,
  Check,
  Trash2,
} from 'lucide-react';
import { formatFriendlyToolError } from '@/lib/mcp-tools';

export interface ToolTraceStep {
  id: string;
  toolName: string;
  state: 'call' | 'result';
  args?: Record<string, unknown>;
  result?: any;
}

function getReadableStepLabel(step: ToolTraceStep): string {
  const args = step.args ?? {};
  const output = step.result?.structuredContent ?? step.result;

  switch (step.toolName) {
    case 'search_restaurants':
      return args.cuisine
        ? `Searched ${args.cuisine} restaurants`
        : 'Searched restaurants';
    case 'get_menu': {
      const restName = output?.restaurant?.name;
      return restName ? `Opened ${restName} menu` : `Opened menu (${args.restaurant_id ?? ''})`;
    }
    case 'add_to_cart': {
      const items = output?.cart?.items;
      const added = Array.isArray(items)
        ? items.find((i: any) => i.dish_id === args.dish_id)
        : null;
      return added
        ? `Added ${added.name} (×${args.quantity ?? 1})`
        : `Added dish ${args.dish_id ?? ''}`;
    }
    case 'view_cart':
      return 'Checked your cart';
    case 'preview_order':
      return 'Prepared your order preview';
    case 'place_order':
      return 'Placed your order';
    case 'track_order':
      return 'Checked live order status';
    case 'get_suggestions':
      return 'Checked weather & time suggestions';
    case 'get_usual_orders':
      return 'Checked your usual orders';
    case 'reorder_from_past':
      return 'Rebuilt cart from past order';
    case 'cancel_order':
      return 'Cancelled order';
    default:
      return step.toolName;
  }
}

function truncateArrays(val: any, maxItems = 5): { data: any; hasTruncated: boolean } {
  let hasTruncated = false;
  const walk = (node: any): any => {
    if (Array.isArray(node)) {
      if (node.length > maxItems) {
        hasTruncated = true;
        return [
          ...node.slice(0, maxItems).map(walk),
          `... (${node.length - maxItems} more items hidden)`,
        ];
      }
      return node.map(walk);
    }
    if (node && typeof node === 'object') {
      const out: Record<string, any> = {};
      for (const k of Object.keys(node)) {
        out[k] = walk(node[k]);
      }
      return out;
    }
    return node;
  };
  return { data: walk(val), hasTruncated };
}

interface ToolTraceGroupProps {
  steps: ToolTraceStep[];
  onRefreshPreview?: () => void;
  onClearAndAdd?: (dishId: string, dishName: string, quantity: number) => Promise<void>;
}

export function ToolTraceGroup({
  steps,
  onRefreshPreview,
  onClearAndAdd,
}: ToolTraceGroupProps) {
  const [expanded, setExpanded] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showAllArrays, setShowAllArrays] = useState(false);
  const [copied, setCopied] = useState(false);
  const [clearing, setClearing] = useState(false);

  const rawPayload = useMemo(
    () =>
      steps.map((s) => ({
        tool: s.toolName,
        args: s.args,
        result: s.result,
      })),
    [steps],
  );

  const { data: truncatedPayload, hasTruncated } = useMemo(
    () => truncateArrays(rawPayload, 5),
    [rawPayload],
  );

  if (steps.length === 0) return null;

  const isRunning = steps.some((s) => s.state !== 'result');
  const failedSteps = steps.filter(
    (s) => s.state === 'result' && Boolean(s.result?.isError || s.result?.error),
  );
  const hasError = failedSteps.length > 0;

  // Deduplicate warnings so each warning appears once
  const uniqueWarnings: Array<ReturnType<typeof formatFriendlyToolError> & { id: string }> = [];
  const seenMsg = new Set<string>();
  for (const fs of failedSteps) {
    const f = formatFriendlyToolError(fs.result);
    if (!seenMsg.has(f.message)) {
      seenMsg.add(f.message);
      uniqueWarnings.push({ ...f, id: fs.id });
    }
  }

  const displayedJson = JSON.stringify(
    showAllArrays ? rawPayload : truncatedPayload,
    null,
    2,
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(rawPayload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard failures
    }
  };

  return (
    <div className="my-2 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--surface-2)]"
      >
        <div className="flex items-center gap-2">
          {isRunning ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--fg)]" />
          ) : hasError ? (
            <AlertCircle className="h-3.5 w-3.5 text-amber-400" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 text-[var(--fg)]" />
          )}
          <span className="font-medium text-[var(--fg)]">
            {isRunning ? 'Genie is working...' : 'Genie worked on it'}
          </span>
          <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--fg-muted)]">
            {steps.length} {steps.length === 1 ? 'step' : 'steps'}
          </span>
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[var(--fg-muted)] transition-transform ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Deduplicated friendly warnings */}
      {uniqueWarnings.length > 0 && (
        <div className="border-t border-[var(--border)] bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
          {uniqueWarnings.map((w) => (
            <div
              key={w.id}
              className="flex flex-wrap items-center justify-between gap-2 py-0.5"
            >
              <span>{w.message}</span>
              <div className="flex items-center gap-1.5">
                {w.canRefreshPreview && onRefreshPreview && (
                  <button
                    type="button"
                    onClick={onRefreshPreview}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/30"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh Preview
                  </button>
                )}
                {w.clearAndAdd && onClearAndAdd && (
                  <button
                    type="button"
                    disabled={clearing}
                    onClick={async () => {
                      setClearing(true);
                      try {
                        await onClearAndAdd(
                          w.clearAndAdd!.dishId,
                          w.clearAndAdd!.dishName,
                          w.clearAndAdd!.quantity,
                        );
                      } finally {
                        setClearing(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/30 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    {clearing ? 'Switching...' : 'Clear and add'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="border-t border-[var(--border)] px-3.5 py-2.5"
          >
            <ul className="space-y-1.5">
              {steps.map((step) => {
                const err =
                  step.state === 'result' &&
                  Boolean(step.result?.isError || step.result?.error);
                const errCode = err ? step.result?.code : null;
                return (
                  <li key={step.id} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[var(--fg)]">
                      {step.state !== 'result' ? (
                        <Loader2 className="h-3 w-3 animate-spin text-[var(--fg-muted)]" />
                      ) : err ? (
                        <AlertCircle className="h-3 w-3 text-amber-400" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3 text-[var(--fg)]" />
                      )}
                      <span>{getReadableStepLabel(step)}</span>
                      {errCode && (
                        <span className="font-mono text-[10px] text-amber-300">
                          ({errCode})
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-[var(--fg-subtle)]">
                      {step.toolName}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="mt-2.5 border-t border-[var(--border)] pt-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowDetails((v) => !v)}
                  className="font-mono text-[10px] text-[var(--fg-muted)] underline underline-offset-2 hover:text-[var(--fg)]"
                >
                  {showDetails ? 'Hide Details' : 'Details (raw JSON)'}
                </button>

                {showDetails && (
                  <div className="flex items-center gap-2">
                    {hasTruncated && (
                      <button
                        type="button"
                        onClick={() => setShowAllArrays((v) => !v)}
                        className="font-mono text-[10px] text-[var(--fg-muted)] underline underline-offset-2 hover:text-[var(--fg)]"
                      >
                        {showAllArrays ? 'Show first 5' : 'Show all'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--fg)] hover:border-[var(--border-strong)]"
                    >
                      {copied ? (
                        <>
                          <Check className="h-2.5 w-2.5" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-2.5 w-2.5" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {showDetails && (
                <pre className="mt-2 max-h-60 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[10px] text-[var(--fg-muted)]">
                  {displayedJson}
                </pre>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
