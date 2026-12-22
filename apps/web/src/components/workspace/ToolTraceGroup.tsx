'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronDown,
  RefreshCw,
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
    case 'cancel_order':
      return 'Cancelled order';
    default:
      return step.toolName;
  }
}

interface ToolTraceGroupProps {
  steps: ToolTraceStep[];
  onRefreshPreview?: () => void;
}

export function ToolTraceGroup({ steps, onRefreshPreview }: ToolTraceGroupProps) {
  const [expanded, setExpanded] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  if (steps.length === 0) return null;

  const isRunning = steps.some((s) => s.state !== 'result');
  const failedSteps = steps.filter(
    (s) => s.state === 'result' && Boolean(s.result?.isError || s.result?.error),
  );
  const hasError = failedSteps.length > 0;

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

      {/* Always show friendly error banner if any step failed */}
      {hasError && (
        <div className="border-t border-[var(--border)] bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
          {failedSteps.map((fs) => {
            const friendly = formatFriendlyToolError(fs.result);
            return (
              <div
                key={fs.id}
                className="flex flex-wrap items-center justify-between gap-2 py-0.5"
              >
                <span>{friendly.message}</span>
                {friendly.canRefreshPreview && onRefreshPreview && (
                  <button
                    type="button"
                    onClick={onRefreshPreview}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/30"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh Preview
                  </button>
                )}
              </div>
            );
          })}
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
                const friendly = err ? formatFriendlyToolError(step.result) : null;
                return (
                  <li key={step.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[var(--fg)]">
                        {step.state !== 'result' ? (
                          <Loader2 className="h-3 w-3 animate-spin text-[var(--fg-muted)]" />
                        ) : err ? (
                          <AlertCircle className="h-3 w-3 text-amber-400" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3 text-[var(--fg)]" />
                        )}
                        <span>{getReadableStepLabel(step)}</span>
                      </div>
                      <span className="font-mono text-[10px] text-[var(--fg-subtle)]">
                        {step.toolName}
                      </span>
                    </div>
                    {friendly && (
                      <p className="pl-5 text-[11px] text-amber-300">
                        {friendly.message}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="mt-2.5 border-t border-[var(--border)] pt-2">
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className="font-mono text-[10px] text-[var(--fg-muted)] underline underline-offset-2 hover:text-[var(--fg)]"
              >
                {showDetails ? 'Hide Details' : 'Details (raw JSON)'}
              </button>
              {showDetails && (
                <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-[var(--bg)] p-2 font-mono text-[10px] text-[var(--fg-muted)]">
                  {JSON.stringify(
                    steps.map((s) => ({
                      tool: s.toolName,
                      args: s.args,
                      result: s.result,
                    })),
                    null,
                    2,
                  )}
                </pre>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
