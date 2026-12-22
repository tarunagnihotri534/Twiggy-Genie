'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Terminal, CheckCircle2, AlertCircle, Loader2, ChevronDown } from 'lucide-react';

interface ToolCallCardProps {
  toolName: string;
  state: 'partial-call' | 'call' | 'result';
  args?: Record<string, unknown>;
  result?: any;
}

export function ToolCallCard({ toolName, state, args, result }: ToolCallCardProps) {
  const [open, setOpen] = useState(false);
  const isError = Boolean(result?.isError || result?.error);
  const isRunning = state !== 'result';

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="my-1.5 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-[var(--surface-2)]"
      >
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
          <span className="font-mono font-medium text-[var(--fg)]">{toolName}</span>
          {isRunning ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] text-[var(--fg-muted)]">
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
              running
            </span>
          ) : isError ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-[10px] text-red-400">
              <AlertCircle className="h-2.5 w-2.5" />
              blocked
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] text-[var(--fg)]">
              <CheckCircle2 className="h-2.5 w-2.5" />
              done
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[var(--fg-muted)] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="border-t border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-[11px] text-[var(--fg-muted)]"
          >
            {args && Object.keys(args).length > 0 && (
              <div className="mb-1.5">
                <div className="mb-0.5 text-[10px] uppercase tracking-wider text-[var(--fg-subtle)]">
                  Args
                </div>
                <pre className="overflow-x-auto whitespace-pre-wrap text-[var(--fg)]">
                  {JSON.stringify(args, null, 2)}
                </pre>
              </div>
            )}
            {result !== undefined && (
              <div>
                <div className="mb-0.5 text-[10px] uppercase tracking-wider text-[var(--fg-subtle)]">
                  Output
                </div>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-[var(--fg)]">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
