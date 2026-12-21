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
      className="my-1.5 overflow-hidden rounded-xl border border-[#222222] bg-[#080808] text-xs"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-[#111111]"
      >
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-zinc-400" />
          <span className="font-mono font-medium text-white">{toolName}</span>
          {isRunning ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#2e2e2e] bg-[#141414] px-2 py-0.5 text-[10px] text-zinc-300">
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
              running
            </span>
          ) : isError ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-600 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-200">
              <AlertCircle className="h-2.5 w-2.5" />
              blocked
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] text-white">
              <CheckCircle2 className="h-2.5 w-2.5" />
              done
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="border-t border-[#1e1e1e] bg-black/70 px-3 py-2 font-mono text-[11px] text-zinc-400"
          >
            {args && Object.keys(args).length > 0 && (
              <div className="mb-1.5">
                <div className="mb-0.5 text-[10px] uppercase tracking-wider text-zinc-500">
                  Args
                </div>
                <pre className="overflow-x-auto whitespace-pre-wrap text-zinc-300">
                  {JSON.stringify(args, null, 2)}
                </pre>
              </div>
            )}
            {result !== undefined && (
              <div>
                <div className="mb-0.5 text-[10px] uppercase tracking-wider text-zinc-500">
                  Output
                </div>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-zinc-300">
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
