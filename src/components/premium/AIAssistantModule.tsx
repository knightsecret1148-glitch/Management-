import React, { useState } from 'react';
import { FileText, Send, Sparkles } from 'lucide-react';
import { useHRStore } from '../../context/HRStoreContext';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { LoadingSkeleton } from '../common/LoadingSkeleton';
import { useToast } from '../common/Toast';

const SAMPLE_QUERIES = [
  'Which department had the most late marks recently?',
  'Summarize staff attendance anomalies and outside-campus requests.',
  'What is our total monthly PF and Maharashtra Professional Tax liability?',
];

export const AIAssistantModule: React.FC = () => {
  const { settings, employees, departments, attendance, leaveRequests, payrollRuns } = useHRStore();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);

  const buildSnapshot = () => ({
    totalStaff: employees.length,
    departments: departments.map((d) => ({
      name: d.name,
      staffCount: employees.filter((e) => e.departmentId === d.id).length,
      lateCount: attendance.filter(
        (a) => a.status === 'late' && employees.some((e) => e.id === a.employeeId && e.departmentId === d.id)
      ).length,
    })),
    suspiciousPunches: attendance.filter((a) => a.isSuspicious).length,
    outsideRequestsPending: attendance.filter((a) => a.outsideRequestStatus === 'pending_admin').length,
    pendingLeaves: leaveRequests.filter((l) => l.status.startsWith('pending')).length,
    latestPayrollRun: payrollRuns[0] ?? null,
  });

  const askGemini = async (promptText: string, mode: 'qa' | 'monthly_report' = 'qa') => {
    if (!promptText.trim()) return;
    setLoading(true);
    setMessages((prev) => [...prev, { role: 'user', text: promptText }]);
    setQuery('');

    try {
      const hrContext = buildSnapshot();
      let answer = '';

      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase.functions.invoke('ai-insights', {
            body: { query: promptText, mode, hrContext },
          });
          if (!error && data?.answer) {
            answer = data.answer;
          }
        } catch {
          // Edge Function may not be deployed yet; fall back to local Express server route
        }
      }

      if (!answer) {
        const res = await fetch('/api/ai-insights', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: promptText, mode, hrContext }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'AI service unavailable');
        answer = data.answer;
      }

      setMessages((prev) => [...prev, { role: 'assistant', text: answer }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Insights service';
      showToast(msg, 'error');
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Error: ${msg}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0E9F8E]" />
            AI HR Insights Assistant
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Secured server-side Gemini integration · Natural-language workforce analytics &amp; executive summaries
          </p>
        </div>
        <button
          disabled={loading}
          onClick={() =>
            askGemini(
              `Generate a formal Monthly HR Executive Report for ${settings.collegeName} covering attendance, late marks, leave approvals, and payroll readiness.`,
              'monthly_report'
            )
          }
          className="px-4 py-2 rounded-xl bg-[#0F2A4A] text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
        >
          <FileText className="w-3.5 h-3.5" />
          Generate Monthly HR Report
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {SAMPLE_QUERIES.map((q) => (
          <button
            key={q}
            disabled={loading}
            onClick={() => askGemini(q)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 hover:border-[#0E9F8E]"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 min-h-[280px]">
        {messages.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Ask any HR question about attendance, department punctuality, leaves, or payroll.
          </div>
        ) : (
          messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-xl p-4 text-xs leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#0F2A4A] text-white ml-8'
                  : 'bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200 mr-8'
              }`}
            >
              {m.text}
            </div>
          ))
        )}
        {loading && (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 mr-8 space-y-2">
            <div className="text-xs text-slate-500">Analyzing college HR records...</div>
            <LoadingSkeleton variant="inline" />
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          askGemini(query);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask e.g. 'Which department had the most late marks?'"
          className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E9F8E]"
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-5 py-2.5 rounded-xl bg-[#0E9F8E] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" /> Ask
        </button>
      </form>
    </div>
  );
};
