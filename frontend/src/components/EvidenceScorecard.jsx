import React from 'react';
import { ShieldCheck, ShieldAlert, Timer, Layers } from 'lucide-react';

export default function EvidenceScorecard({ message }) {
  if (message.role !== 'assistant' || message.grounded === undefined) return null;
  const confidence = Math.round((message.confidence || 0) * 100);
  const grounded = message.grounded;
  return (
    <div className={`mt-4 grid grid-cols-2 gap-2 rounded-xl border p-3 text-[11px] ${grounded ? 'border-emerald-500/25 bg-emerald-500/5' : 'border-amber-500/25 bg-amber-500/5'}`}>
      <div className="flex items-center gap-1.5 text-slate-300"><span className={grounded ? 'text-emerald-400' : 'text-amber-400'}>{grounded ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}</span>{grounded ? 'Grounded answer' : 'Evidence insufficient'}</div>
      <div className="text-right text-slate-400">Confidence <strong className="text-slate-200">{confidence}%</strong></div>
      <div className="flex items-center gap-1.5 text-slate-400"><Layers className="w-3.5 h-3.5" />{message.citations?.length || 0} verified source{message.citations?.length === 1 ? '' : 's'}</div>
      <div className="flex justify-end items-center gap-1 text-slate-500"><Timer className="w-3.5 h-3.5" />{message.retrievalMetrics?.latencyMs ?? '–'}ms retrieval</div>
    </div>
  );
}
