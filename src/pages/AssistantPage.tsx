import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Send, ArrowRight, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { runLocalAssistant, SUGGESTED_ASSISTANT_QUESTIONS, type AssistantAnswer } from '../lib/assistant';
import { PageHeader } from '../components/shared/SharedWidgets';
import { Badge, Button, Card, Input } from '../components/ui/primitives';

export function AssistantPage() {
  const navigate = useNavigate();
  const { data, activeBranchId } = useAppStore();
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<AssistantAnswer[]>([]);

  const ask = (text: string) => {
    const answer = runLocalAssistant(data, activeBranchId, text);
    setHistory((prev) => [answer, ...prev]);
    setQuery('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    ask(query);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Simulated Local Assistant"
        subtitle="Rule-based query helper reading only verified local records — no external AI, predictions, or safety recommendations."
        actions={<Badge tone="butter">Simulated local assistant — no external AI</Badge>}
      />

      <Card className="p-5 space-y-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about overdue rentals, pending reviews, toy stock, memberships, or sales…"
          />
          <Button type="submit" variant="primary">
            <Send className="w-4 h-4" /> Ask
          </Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_ASSISTANT_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => ask(q)}
              className="rounded-full border border-sky-200 dark:border-slate-700 bg-sky-50 dark:bg-slate-800 px-3 py-1 text-xs font-medium text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 inline mr-1" />
              {q}
            </button>
          ))}
        </div>
      </Card>

      {history.length === 0 ? (
        <Card className="p-8 text-center text-xs text-slate-500">
          <Bot className="w-8 h-8 mx-auto text-sky-500 mb-2" />
          Choose a suggested question above or type keywords to inspect your live branch records.
        </Card>
      ) : (
        <div className="space-y-4">
          {history.map((ans, idx) => (
            <Card key={idx} className="p-5 space-y-3 border-l-4 border-l-sky-500">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">“{ans.query}”</span>
                <Badge tone={ans.supported ? 'green' : 'slate'}>{ans.supported ? 'Verified Local Match' : 'Out of Scope'}</Badge>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200">{ans.summary}</p>
              <div className="text-[11px] text-slate-500 font-mono bg-slate-50 dark:bg-slate-800/70 rounded-lg px-3 py-1.5">
                {ans.appliedFilter}
              </div>
              {ans.highlights.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ans.highlights.map((h) => (
                    <div key={h.label} className="rounded-xl bg-sky-50 dark:bg-slate-800 p-2.5 text-center">
                      <div className="text-[10px] text-slate-500">{h.label}</div>
                      <div className="text-base font-extrabold text-sky-700 dark:text-sky-300 tabular-nums">{h.value}</div>
                    </div>
                  ))}
                </div>
              )}
              {ans.links.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {ans.links.map((lnk, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => navigate(lnk.route)}
                      className="w-full text-left flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span className="font-semibold">{lnk.label}</span>
                      <span className="flex items-center gap-2 text-slate-500">
                        {lnk.meta} <ArrowRight className="w-3.5 h-3.5 text-sky-600" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
