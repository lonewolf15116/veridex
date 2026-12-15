"use client";

import { useState, useRef, useCallback } from "react";
import { critiqueToPlainText, critiqueToMarkdown, summarizeCritique, finishPending, CritiqueEvents } from "./critique-outcome";
import type { Severity, Flaw, LensState, LensId, CriticPassResult, LensDefinition, ExportExtras } from "./critique-outcome";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

type Mode = "plan" | "idea";
type Stage = "idea" | "building" | "traction" | "established";
type Evidence = "measured" | "estimate" | "unknown";
type RefinePhase = "none" | "running" | "done" | "spent";

interface PromptedBy { lens: string; title: string; severity: string }
interface Question {
  gap: string;
  text: string;
  kind: "text" | "numbers";
  informs: string[];
  prompted_by: PromptedBy[];
}
interface NumberRow { label: string; value: string; evidence: Evidence }
interface AnswerState { skipped: boolean; text: string; numbers: NumberRow[] }
interface GapsRecord {
  answered: { question: Question; excerpt: string }[];
  skipped: Question[];
}
interface SsePayload {
  lens?: string;
  result?: CriticPassResult;
  reason?: string;
  questions?: Question[];
  refine_token?: string;
  refinement?: { lenses?: string[]; gaps_filled?: string[]; gaps_skipped?: string[] };
}

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

const LENSES: { id: LensId; tag: string; label: string; description: string }[] = [
  { id: "pre_mortem",            tag: "LENS 01", label: "Pre-Mortem",            description: "18 months from now — it failed. Reconstruct why." },
  { id: "unit_economics",        tag: "LENS 02", label: "Unit Economics",        description: "Does the math actually work at every stage?" },
  { id: "adversarial_competitor",tag: "LENS 03", label: "Adversarial Competitor",description: "You're a well-funded rival. How do you kill this?" },
  { id: "execution_risk",        tag: "LENS 04", label: "Execution Risk",        description: "What's most likely to break in shipping?" },
  { id: "evidence_audit",        tag: "LENS 05", label: "Evidence Audit",        description: "Are the numbers real — or an artefact of how they were produced?" },
];

const SEV: Record<Severity, { badge: string; border: string; qbg: string; dot: string }> = {
  low:      { badge: "text-white/40 bg-white/5 border-white/10",          border: "border-white/[0.07]",    qbg: "bg-white/[0.025]",      dot: "bg-white/25" },
  medium:   { badge: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20", border: "border-yellow-400/10",   qbg: "bg-yellow-400/[0.04]",  dot: "bg-yellow-400" },
  high:     { badge: "text-orange-400 bg-orange-400/10 border-orange-400/20", border: "border-orange-400/10",   qbg: "bg-orange-400/[0.04]",  dot: "bg-orange-400" },
  critical: { badge: "text-red-400 bg-red-400/10 border-red-400/20",      border: "border-red-400/10",      qbg: "bg-red-400/[0.04]",     dot: "bg-red-400" },
};

const GAP_LABEL: Record<string, string> = {
  buyer: "Customer",
  demand_evidence: "Demand evidence",
  pricing: "Pricing",
  acquisition: "Acquisition",
  key_numbers: "Key numbers",
  assumptions: "Assumptions",
  alternatives: "Alternatives",
  differentiation: "Differentiation",
};

const STAGES: { id: Stage; label: string }[] = [
  { id: "idea",        label: "Idea" },
  { id: "building",    label: "Building (pre-launch)" },
  { id: "traction",    label: "Early traction" },
  { id: "established", label: "Established business" },
];

const EVIDENCE_LABEL: Record<Evidence, string> = {
  measured: "Measured",
  estimate: "Estimate",
  unknown: "Don't know",
};

function idleStates(): Record<LensId, LensState> {
  return {
    pre_mortem:             { status: "idle" },
    unit_economics:         { status: "idle" },
    adversarial_competitor: { status: "idle" },
    execution_risk:         { status: "idle" },
    evidence_audit:         { status: "idle" },
  };
}

const SEV_ORDER: Severity[] = ["critical", "high", "medium", "low"];

// ─────────────────────────────────────────────
// Small helpers
// ─────────────────────────────────────────────

function sevRank(s: Severity) { return SEV_ORDER.indexOf(s); }

function Divider() {
  return <div className="border-t border-white/[0.06]" />;
}

function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">
      {children}
    </span>
  );
}

// ─────────────────────────────────────────────
// Flaw card
// ─────────────────────────────────────────────

function FlawCard({ flaw }: { flaw: Flaw }) {
  const s = SEV[flaw.severity];
  return (
    <div className={`rounded-xl border ${s.border} bg-white/[0.02] overflow-hidden`}>
      <div className="px-4 pt-4 pb-3 space-y-2">
        <div className="flex items-start gap-3 justify-between">
          <p className="text-[13px] font-semibold text-white/90 leading-snug flex-1">{flaw.title}</p>
          <span className={`shrink-0 mt-0.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${s.badge}`}>
            {flaw.severity}
          </span>
        </div>
        <p className="text-[12px] text-white/45 leading-relaxed">{flaw.description}</p>
        {flaw.gap && (
          <span className="inline-block rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-white/40">
            {GAP_LABEL[flaw.gap] ?? flaw.gap}
          </span>
        )}
      </div>
      <div className={`border-t ${s.border} ${s.qbg} px-4 py-3`}>
        <p className="text-[11px] text-white/55 font-medium leading-relaxed">
          <span className="text-white/20 mr-1.5">→</span>{flaw.question}
        </p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Lens panel
// ─────────────────────────────────────────────

function LensPanel({ lens, state }: { lens: typeof LENSES[number]; state: LensState }) {
  const [open, setOpen] = useState(false);
  const isDone    = state.status === "done";
  const isRunning = state.status === "running";
  const isError   = state.status === "error";
  const isIdle    = state.status === "idle";

  const critCount = isDone ? state.result.flaws.filter(f => f.severity === "critical").length : 0;
  const highCount = isDone ? state.result.flaws.filter(f => f.severity === "high").length : 0;
  const total     = isDone ? state.result.flaws.length : 0;

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 ${
        isDone    ? "border-white/10 bg-[#111] cursor-pointer hover:border-white/[0.15]"
        : isRunning ? "border-white/10 bg-[#0f0f0f]"
        : isError   ? "border-red-500/20 bg-[#0f0f0f]"
        : "border-white/[0.06] bg-[#0c0c0c]"
      }`}
      onClick={() => isDone && setOpen(o => !o)}
    >
      {/* Header row */}
      <div className="flex items-center justify-between px-6 py-5">
        <div className="flex items-center gap-4">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.07] shrink-0">
            {isRunning ? <span className="w-1.5 h-1.5 rounded-full bg-white/50 animate-pulse" />
              : isDone   ? <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
              : isError  ? <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
              : <span className="w-1.5 h-1.5 rounded-full bg-white/15" />}
          </div>
          <div>
            <Tag>{lens.tag}</Tag>
            <p className={`font-semibold text-[15px] leading-tight mt-0.5 ${isIdle ? "text-white/30" : "text-white/90"}`}>
              {lens.label}
            </p>
            <p className={`text-[11px] mt-0.5 ${isIdle ? "text-white/15" : "text-white/35"}`}>
              {lens.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRunning && <span className="text-[11px] text-white/30 italic">Analyzing…</span>}
          {isError   && <span className="text-[11px] text-red-400/70">Failed</span>}
          {isDone && (
            <>
              {critCount > 0 && <span className="rounded-full bg-red-400/10 border border-red-400/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-red-400">{critCount} critical</span>}
              {highCount > 0 && <span className="rounded-full bg-orange-400/10 border border-orange-400/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-orange-400">{highCount} high</span>}
              <span className="text-[11px] text-white/25 font-mono ml-1">{total} flaws</span>
              <span className="text-white/20 text-[13px] ml-2 select-none">{open ? "↑" : "↓"}</span>
            </>
          )}
        </div>
      </div>

      {/* Expanded */}
      {isDone && open && (
        <>
          <Divider />
          <div className="px-6 py-5 border-b border-white/[0.06]">
            <Tag>Summary</Tag>
            <p className="mt-2 text-[13px] text-white/55 leading-relaxed">{state.result.summary}</p>
          </div>
          <div className="px-6 py-5 space-y-3">
            <Tag>Findings</Tag>
            <div className="space-y-3 mt-2">
              {[...state.result.flaws]
                .sort((a, b) => sevRank(a.severity) - sevRank(b.severity))
                .map((flaw, i) => <FlawCard key={i} flaw={flaw} />)}
            </div>
          </div>
        </>
      )}

      {isError && "reason" in state && (
        <>
          <Divider />
          <div className="px-6 py-4">
            <p className="text-[11px] text-red-400/60">{state.reason}</p>
          </div>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Landing sections
// ─────────────────────────────────────────────

function Hero({ onTry }: { onTry: () => void }) {
  return (
    <section className="pt-20 pb-24 border-b border-white/[0.06]">
      <div className="mx-auto max-w-3xl px-6 space-y-8">
        {/* Badge */}
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
          <span className="h-1 w-1 rounded-full bg-white/40" />
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">Veridex · veridex.fyi</span>
        </div>

        {/* Headline */}
        <div className="space-y-4">
          <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-[-0.02em] text-white max-w-xl">
            Before you present your strategy, break it.
          </h1>
          <p className="text-[14px] text-white/45 leading-relaxed max-w-lg">
            Veridex stress-tests your thinking — exposing blind spots, weak logic, and execution risks in minutes. Five independent AI critics. No flattery. Works on a full plan or a two-line idea.
          </p>
        </div>

        {/* CTAs */}
        <div className="flex items-center gap-3">
          <button
            onClick={onTry}
            className="rounded-xl bg-white px-6 py-3 text-[13px] font-semibold text-black hover:opacity-90 active:scale-[0.98] transition-all"
          >
            Try Veridex free
          </button>
          <a
            href="#how-it-works"
            className="rounded-xl border border-white/10 px-6 py-3 text-[13px] font-semibold text-white/60 hover:text-white hover:border-white/20 transition-all"
          >
            See how it works
          </a>
        </div>

        {/* Social proof strip */}
        <p className="text-[11px] text-white/20 font-medium">
          No account required · Runs in ~30 seconds · Your document is sent to OpenAI for analysis and is not stored on our servers.
        </p>
      </div>
    </section>
  );
}

function ProblemSection() {
  const items = [
    "Hidden assumptions go unchecked until it's too late",
    "Weak logic survives internal reviews — nobody wants to be the critic",
    "No one plays the role of a truly adversarial reviewer",
    "AI tools generate ideas and validate them — they don't challenge them",
  ];
  return (
    <section className="py-20 border-b border-white/[0.06]">
      <div className="mx-auto max-w-3xl px-6">
        <Tag>The problem</Tag>
        <h2 className="mt-3 text-[28px] sm:text-[32px] font-semibold leading-tight tracking-[-0.02em] text-white max-w-lg">
          Most strategies don't fail because they're bad. They fail because they're untested.
        </h2>
        <div className="mt-8 grid gap-3">
          {items.map((item, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-5 py-4">
              <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-white/20" />
              <p className="text-[13px] text-white/55 leading-relaxed">{item}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { n: "01", title: "Paste your plan — or just an idea", body: "Drop in a strategy doc, pitch, or plan. Only have an idea? Two sentences and your stage are enough — Veridex asks for what's missing." },
    { n: "02", title: "Five critics analyze in parallel", body: "Pre-Mortem, Unit Economics, Adversarial Competitor, Execution Risk, and Evidence Audit all run simultaneously in ~30 seconds." },
    { n: "03", title: "Get a structured critique", body: "Each lens returns a summary, ranked flaws by severity, and the sharpest question you need to answer next." },
  ];
  return (
    <section id="how-it-works" className="py-20 border-b border-white/[0.06]">
      <div className="mx-auto max-w-3xl px-6">
        <Tag>How it works</Tag>
        <h2 className="mt-3 text-[28px] sm:text-[32px] font-semibold leading-tight tracking-[-0.02em] text-white">
          Veridex acts as your strategy red-team.
        </h2>
        <div className="mt-10 grid gap-4">
          {steps.map((s) => (
            <div key={s.n} className="flex gap-6 rounded-2xl border border-white/[0.06] bg-[#111] px-6 py-5">
              <span className="text-[28px] font-bold text-white/[0.07] leading-none shrink-0 font-mono">{s.n}</span>
              <div>
                <p className="font-semibold text-[14px] text-white/85">{s.title}</p>
                <p className="mt-1 text-[12px] text-white/40 leading-relaxed">{s.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function LensPreview() {
  // Excerpts from a real Veridex run on demos/04-cascade-spider.md (a crypto trading-bot strategy).
  const lenses = [
    {
      tag: "LENS 01", label: "Pre-Mortem", severity: "critical" as Severity,
      summary: "The plan rests on a narrow causal chain: a 3σ up-move plus falling open interest means forced liquidations, which means a short-lived spike that can be sold into. That causal link proved fragile.",
      flaw: "Core causation assumption: OI drop + price spike ⇒ reliable mean reversion", question: "Can you show with labelled, out-of-sample events that this setup predicts a high-probability retrace, and quantify when it fails?",
    },
    {
      tag: "LENS 02", label: "Unit Economics", severity: "critical" as Severity,
      summary: "The document gives projected MRR and a $49/month price but no unit-economics backing: no per-user serving costs, CAC, churn, LTV or payback model.",
      flaw: "No per-user cost breakdown (compute, storage, messaging, support)", question: "What are total monthly infrastructure costs at 500 and at 5,000 subscribers?",
    },
    {
      tag: "LENS 03", label: "Adversarial Competitor", severity: "critical" as Severity,
      summary: "The edge is a simple rule on public data, with no proprietary data and no distribution moat. An incumbent can replicate and bundle it cheaply.",
      flaw: "Core edge is trivial to replicate or neutralize", question: "What do you own that prevents an exchange or large platform from shipping an identical signal for free?",
    },
    {
      tag: "LENS 04", label: "Execution Risk", severity: "critical" as Severity,
      summary: "The plan understates the operational work of running a live, leveraged, multi-asset bot. One small server and one operator is a single point of failure.",
      flaw: "Single server + single operator = catastrophic failure point", question: "What redundancy, monitoring and emergency actions will you have before going live, so one failure can't leave positions uncontrolled?",
    },
    {
      tag: "LENS 05", label: "Evidence Audit", severity: "critical" as Severity,
      summary: "The test period strongly beats training (Sharpe 3.18 vs 1.46). That is a classic sign of leakage, not robustness. The 5-minute open-interest series may not have been available when the strategy acts on it.",
      flaw: "Possible look-ahead from open-interest timing", question: "Re-run with every 5-minute open-interest input lagged by one full bar. Do the +52.9% and Sharpe 3.18 survive?",
    },
  ];

  return (
    <section className="py-20 border-b border-white/[0.06]">
      <div className="mx-auto max-w-3xl px-6">
        <Tag>Example output</Tag>
        <h2 className="mt-3 text-[28px] sm:text-[32px] font-semibold leading-tight tracking-[-0.02em] text-white max-w-lg">
          This is what a real critique looks like.
        </h2>
        <p className="mt-2 text-[13px] text-white/35">Excerpts from actual output on a crypto trading-bot strategy with a +52.9% backtest.</p>
        <p className="mt-3 text-[13px] text-white/55 leading-relaxed max-w-xl">Lens 05 asked the question that mattered: the bot&apos;s open-interest data was stamped about five minutes early, so the backtest was reading the future. With that fixed, the test return fell to −1.6%.</p>

        <div className="mt-8 space-y-3">
          {lenses.map((l) => {
            const s = SEV[l.severity];
            return (
              <div key={l.tag} className="rounded-2xl border border-white/10 bg-[#111] overflow-hidden">
                <div className="flex items-center gap-4 px-6 py-4 border-b border-white/[0.06]">
                  <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-white/[0.04] border border-white/[0.07] shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-white/60" />
                  </div>
                  <div>
                    <Tag>{l.tag}</Tag>
                    <p className="text-[14px] font-semibold text-white/85 mt-0.5">{l.label}</p>
                  </div>
                  <span className={`ml-auto rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${s.badge}`}>
                    {l.severity}
                  </span>
                </div>
                <div className="px-6 py-4 space-y-3">
                  <p className="text-[12px] text-white/45 leading-relaxed">{l.summary}</p>
                  <div className={`rounded-xl border ${s.border} ${s.qbg} px-4 py-3`}>
                    <p className="text-[11px] font-semibold text-white/60 mb-1">{l.flaw}</p>
                    <p className="text-[11px] text-white/40 leading-relaxed">
                      <span className="text-white/20 mr-1">→</span>{l.question}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function DiffTable() {
  const rows = [
    { label: "Generates ideas",       them: true,  us: false },
    { label: "Challenges assumptions",them: false, us: true  },
    { label: "Agrees with your prompt",them: true, us: false },
    { label: "Finds structural flaws", them: false, us: true },
    { label: "Surface-level responses",them: true, us: false },
    { label: "Ranked, structured critique",them: false, us: true },
    { label: "General-purpose",       them: true,  us: false },
    { label: "Strategy-specific lenses",them: false,us: true },
  ];

  return (
    <section className="py-20 border-b border-white/[0.06]">
      <div className="mx-auto max-w-3xl px-6">
        <Tag>Differentiation</Tag>
        <h2 className="mt-3 text-[28px] sm:text-[32px] font-semibold leading-tight tracking-[-0.02em] text-white">
          Built to challenge, not just generate.
        </h2>
        <p className="mt-2 text-[13px] text-white/35 max-w-md">
          ChatGPT will help you refine your strategy. Veridex will tell you where it breaks.
        </p>

        <div className="mt-8 rounded-2xl border border-white/10 bg-[#111] overflow-hidden">
          {/* Table header */}
          <div className="grid grid-cols-3 border-b border-white/[0.06] px-5 py-3">
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/20 col-span-1" />
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/20 text-center">Typical AI</p>
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/60 text-center">Veridex</p>
          </div>
          {rows.map((row, i) => (
            <div
              key={i}
              className={`grid grid-cols-3 items-center px-5 py-3.5 ${i < rows.length - 1 ? "border-b border-white/[0.04]" : ""}`}
            >
              <p className="text-[12px] text-white/50 col-span-1">{row.label}</p>
              <p className="text-center text-[13px]">{row.them ? <span className="text-white/20">✓</span> : <span className="text-white/[0.12]">—</span>}</p>
              <p className="text-center text-[13px]">{row.us   ? <span className="text-white/80">✓</span> : <span className="text-white/[0.12]">—</span>}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function CtaBanner({ onTry }: { onTry: () => void }) {
  return (
    <section className="py-20 border-b border-white/[0.06]">
      <div className="mx-auto max-w-3xl px-6 text-center space-y-6">
        <h2 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-[-0.02em] text-white">
          Run your first critique.
        </h2>
        <p className="text-[14px] text-white/35 max-w-sm mx-auto leading-relaxed">
          No account. No setup. Paste a plan or a two-line idea and get five independent critiques in about 30 seconds.
        </p>
        <button
          onClick={onTry}
          className="rounded-xl bg-white px-8 py-3.5 text-[13px] font-semibold text-black hover:opacity-90 active:scale-[0.98] transition-all"
        >
          Try Veridex free
        </button>
        <p className="text-[11px] text-white/20">Your document is sent to OpenAI for analysis and not stored by Veridex.</p>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────
// Export bar
// ─────────────────────────────────────────────

function ExportBar({ lensStates, lenses = LENSES, extras }: { lensStates: Record<LensId, LensState>; lenses?: readonly LensDefinition[]; extras?: ExportExtras }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const outcome = summarizeCritique(lensStates, lenses);

  const handleCopy = useCallback(async () => {
    const text = critiqueToPlainText(lensStates, lenses, extras);
    if (text === null) return;
    setCopied(false);
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for browsers that block clipboard without HTTPS
      const el = document.createElement("textarea");
      el.value = text;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { /* use download instead */ }
      finally { el.remove(); }
      setCopied(ok);
      setCopyError(!ok);
      if (ok) setTimeout(() => setCopied(false), 2000);
    }
  }, [lensStates, lenses, extras]);

  const handleDownload = useCallback(() => {
    const md = critiqueToMarkdown(lensStates, lenses, extras);
    if (md === null) return;
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `veridex-critique-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [lensStates, lenses, extras]);

  if (!outcome.successful || outcome.settled !== outcome.total) return null;
  return (
    <div className="flex items-center justify-between rounded-2xl border border-white/[0.06] bg-[#0f0f0f] px-6 py-4">
      <div>
        <p className="text-[12px] font-semibold text-white/60">{extras ? "Export refined critique" : "Export original critique"} · {outcome.label}</p>
        <p className="text-[11px] text-white/25 mt-0.5">{outcome.successful}/{outcome.total} requested lenses succeeded. Copy or download as Markdown.</p>
        {copyError && <p role="alert" className="text-[11px] text-amber-300">Clipboard unavailable. Use Download .md instead.</p>}
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={handleCopy}
          className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-[12px] font-semibold text-white/70 transition-all hover:bg-white/[0.07] hover:text-white active:scale-[0.97]"
        >
          {copied ? (
            <><span className="text-green-400">✓</span> Copied</>
          ) : (
            <><span className="text-white/30">⎘</span> Copy</>
          )}
        </button>
        <button
          onClick={handleDownload}
          className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-[12px] font-semibold text-white/70 transition-all hover:bg-white/[0.07] hover:text-white active:scale-[0.97]"
        >
          <span className="text-white/30">↓</span> Download .md
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Streaming + request helpers
// ─────────────────────────────────────────────

async function describeRequestError(res: Response, isRefine = false): Promise<string> {
  let detail: unknown = null;
  try { detail = (await res.json())?.detail; } catch { /* non-JSON body */ }

  if (res.status === 429) {
    const d = (detail ?? {}) as { limit?: number; retry_after_seconds?: number };
    const header = Number(res.headers.get("Retry-After"));
    const secs = d.retry_after_seconds ?? (Number.isFinite(header) && header > 0 ? header : null);
    const limit = d.limit ?? 5;
    const wait = secs == null
      ? "later"
      : secs < 90 ? "in about a minute" : `in about ${Math.ceil(secs / 60)} minutes`;
    return `You've used all ${limit} free critiques for this hour. You can run another ${wait}.`;
  }
  if (res.status === 409) {
    const msg = (detail as { message?: unknown } | null)?.message;
    return typeof msg === "string" && msg
      ? msg
      : "This critique's free refinement is no longer available. Start a new critique to refine again.";
  }
  if (res.status === 422) {
    return isRefine
      ? "Add an answer to at least one question before re-running."
      : "Your document couldn't be accepted. It needs to be between 20 and 10,000 characters.";
  }
  return `Something went wrong on the server (error ${res.status}). Please try again in a minute.`;
}

/** POSTs to the critique stream endpoint and feeds each SSE event to onEvent. */
async function streamCritique(
  body: object,
  signal: AbortSignal,
  expected: readonly LensDefinition[],
  onEvent: (event: string, payload: SsePayload) => void,
): Promise<{ error: string | null; status: number | null }> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
  const isRefine = "refine" in body;
  try {
    const res = await fetch(`${apiUrl}/api/v1/critique/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok || !res.body) {
      return { error: await describeRequestError(res, isRefine), status: res.status };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const events = new CritiqueEvents(expected.map(l => l.id), (event, payload) => {
      onEvent(event, payload as SsePayload);
    });
    try {
      while (true) {
        const { done: streamDone, value } = await reader.read();
        if (streamDone) break;
        events.push(decoder.decode(value, { stream: true }));
      }
      events.push(decoder.decode());
      events.finish();
    } catch {
      await reader.cancel().catch(() => {});
      return { error: "The critique stream was interrupted or invalid. Any completed results are retained.", status: res.status };
    } finally {
      reader.releaseLock();
    }
    return { error: null, status: res.status };
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") return { error: "The critique was interrupted.", status: null };
    console.error("Stream error:", err);
    return {
      error: "Couldn't reach the Veridex server. It may be waking up after being idle. Wait a minute and try again.",
      status: null,
    };
  }
}

function lensLabel(id: string): string {
  return LENSES.find(l => l.id === id)?.label ?? id;
}

function emptyRow(): NumberRow {
  return { label: "", value: "", evidence: "estimate" };
}

function defaultAnswer(): AnswerState {
  return { skipped: false, text: "", numbers: [emptyRow()] };
}

function hasContent(q: Question, a: AnswerState): boolean {
  if (a.skipped) return false;
  return q.kind === "numbers"
    ? a.numbers.some(r => r.label.trim().length > 0)
    : a.text.trim().length > 0;
}

function answerExcerpt(q: Question, a: AnswerState): string {
  const raw = q.kind === "numbers"
    ? a.numbers
        .filter(r => r.label.trim())
        .map(r => `${r.label.trim()}${r.value.trim() ? `: ${r.value.trim()}` : ""} (${EVIDENCE_LABEL[r.evidence].toLowerCase()})`)
        .join("; ")
    : a.text.trim();
  return raw.length > 160 ? `${raw.slice(0, 157)}…` : raw;
}

// ─────────────────────────────────────────────
// Idea Builder: sharpen panel + gaps record
// ─────────────────────────────────────────────

function WhyAsking({ items }: { items: PromptedBy[] }) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <Tag>{"Why we're asking"}</Tag>
      <ul className="space-y-1">
        {items.map((p, i) => (
          <li key={i} className="flex items-start gap-2 text-[11px] text-white/40 leading-relaxed">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-white/20" />
            <span><span className="text-white/55">{lensLabel(p.lens)}</span> · {p.title}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const FIELD_CLASS =
  "rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/80 placeholder-white/20 outline-none focus:border-white/25 disabled:opacity-40";

function QuestionCard({
  q, a, onChange,
}: { q: Question; a: AnswerState; onChange: (next: AnswerState) => void }) {
  const patchRow = (i: number, patch: Partial<NumberRow>) =>
    onChange({ ...a, numbers: a.numbers.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  return (
    <div className="rounded-2xl border border-white/10 bg-[#111] overflow-hidden">
      <div className="px-6 pt-5 pb-4 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <p className="text-[14px] font-semibold text-white/85 leading-snug">{q.text}</p>
          <button
            type="button"
            aria-pressed={a.skipped}
            onClick={() => onChange({ ...a, skipped: !a.skipped })}
            className={`shrink-0 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide transition-all ${
              a.skipped
                ? "border-white/25 bg-white/10 text-white/70"
                : "border-white/10 text-white/35 hover:text-white/60 hover:border-white/20"
            }`}
          >
            {a.skipped ? "Skipped" : "Skip"}
          </button>
        </div>
        <WhyAsking items={q.prompted_by} />
      </div>

      <div className="border-t border-white/[0.06] px-6 py-4 space-y-3">
        {q.kind === "text" ? (
          <>
            <textarea
              value={a.text}
              disabled={a.skipped}
              maxLength={1500}
              onChange={e => onChange({ ...a, text: e.target.value.slice(0, 1500) })}
              placeholder="Your answer, in your own words"
              className={`${FIELD_CLASS} w-full h-24 resize-none leading-relaxed`}
            />
            <p className="text-[11px] text-white/20 font-mono">{a.text.length.toLocaleString()} / 1,500 chars</p>
          </>
        ) : (
          <>
            <div className="space-y-2">
              {a.numbers.map((r, i) => (
                <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_130px] gap-2">
                  <input
                    value={r.label}
                    disabled={a.skipped}
                    maxLength={80}
                    onChange={e => patchRow(i, { label: e.target.value })}
                    placeholder="Label (e.g. Monthly price)"
                    aria-label="Number label"
                    className={FIELD_CLASS}
                  />
                  <input
                    value={r.value}
                    disabled={a.skipped}
                    maxLength={80}
                    onChange={e => patchRow(i, { value: e.target.value })}
                    placeholder="Value"
                    aria-label="Number value"
                    className={FIELD_CLASS}
                  />
                  <select
                    value={r.evidence}
                    disabled={a.skipped}
                    onChange={e => patchRow(i, { evidence: e.target.value as Evidence })}
                    aria-label="Evidence"
                    className={`${FIELD_CLASS} bg-[#111]`}
                  >
                    {(Object.keys(EVIDENCE_LABEL) as Evidence[]).map(k => (
                      <option key={k} value={k}>{EVIDENCE_LABEL[k]}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={a.skipped || a.numbers.length >= 6}
                onClick={() => onChange({ ...a, numbers: [...a.numbers, emptyRow()] })}
                className="text-[11px] font-semibold text-white/50 hover:text-white/80 disabled:opacity-30 transition-all"
              >
                + Add number
              </button>
              <p className="text-[11px] text-white/20 font-mono">{a.numbers.length} / 6 rows</p>
            </div>
            <p className="text-[11px] text-white/25 leading-relaxed">
              Measured means a figure you have observed yourself. Veridex does not verify it.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function SharpenPanel({
  questions, answers, onChange, canSubmit, busy, onSubmit,
}: {
  questions: Question[];
  answers: Record<string, AnswerState>;
  onChange: (gap: string, next: AnswerState) => void;
  canSubmit: boolean;
  busy: boolean;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <Tag>Sharpen this critique</Tag>
        <p className="mt-2 text-[12px] text-white/45 leading-relaxed max-w-xl">
          {"Answer any of these to sharpen the critique. Each comes from a finding above. Your answers go in as your own claims; Veridex never fills them in."}
        </p>
      </div>
      {questions.map(q => (
        <QuestionCard
          key={q.gap}
          q={q}
          a={answers[q.gap] ?? defaultAnswer()}
          onChange={next => onChange(q.gap, next)}
        />
      ))}
      <div className="flex flex-col items-start gap-2">
        <button
          onClick={onSubmit}
          disabled={!canSubmit || busy}
          className="rounded-xl bg-white px-5 py-2.5 text-[13px] font-semibold text-black transition-all disabled:opacity-25 hover:opacity-90 active:scale-[0.98]"
        >
          Re-run with my answers — free
        </button>
        <p className="text-[11px] text-white/25">
          Re-runs only the lenses your answers affect. One free refinement per critique.
        </p>
      </div>
    </div>
  );
}

function GapsFilledBox({ record }: { record: GapsRecord }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#111] overflow-hidden">
      <div className="px-6 py-5 border-b border-white/[0.06] space-y-2">
        <Tag>Gaps you filled</Tag>
        <p className="text-[12px] text-white/40 leading-relaxed">
          This is a record of what you added. Whether it changes the verdict is shown by the refined critique above, not by this list.
        </p>
      </div>
      <div className="px-6 py-5 space-y-5">
        {record.answered.map(({ question, excerpt }) => (
          <div key={question.gap} className="space-y-2">
            <p className="text-[13px] font-semibold text-white/80 leading-snug">{question.text}</p>
            <p className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[12px] text-white/55 leading-relaxed">
              {excerpt}
            </p>
            <WhyAsking items={question.prompted_by} />
          </div>
        ))}
        {record.skipped.length > 0 && (
          <div className="space-y-2 border-t border-white/[0.06] pt-4">
            <Tag>Skipped</Tag>
            <ul className="space-y-1">
              {record.skipped.map(q => (
                <li key={q.gap} className="text-[12px] text-white/35 leading-relaxed">{q.text}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Product (critique tool)
// ─────────────────────────────────────────────

function CritiqueProduct() {
  const [doc, setDoc] = useState("");
  const [mode, setMode]   = useState<Mode>("plan");
  const [stage, setStage] = useState<Stage>("idea");
  const [lensStates, setLensStates] = useState<Record<LensId, LensState>>(idleStates);
  const [running, setRunning]     = useState(false);
  const [done, setDone]           = useState(false);
  const [firstInterrupted, setFirstInterrupted] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [errorTitle, setErrorTitle]     = useState("Critique not started");
  const abortRef                  = useRef<AbortController | null>(null);

  // Idea Builder state
  const [ideaRun, setIdeaRun]           = useState<{ doc: string; stage: Stage } | null>(null);
  const [questions, setQuestions]       = useState<Question[]>([]);
  const [refineToken, setRefineToken]   = useState<string | null>(null);
  const [answers, setAnswers]           = useState<Record<string, AnswerState>>({});
  const [refinePhase, setRefinePhase]   = useState<RefinePhase>("none");
  const [refinedStates, setRefinedStates] = useState<Record<LensId, LensState>>(idleStates);
  const [refineRequested, setRefineRequested] = useState<readonly LensDefinition[]>([]);
  const [gapsRecord, setGapsRecord]     = useState<GapsRecord | null>(null);
  const [showFirst, setShowFirst]       = useState(true);

  function updateLens(id: LensId, state: LensState) {
    setLensStates(prev => ({ ...prev, [id]: state }));
  }
  function updateRefined(id: LensId, state: LensState) {
    setRefinedStates(prev => ({ ...prev, [id]: state }));
  }

  async function runCritique() {
    if (!doc.trim() || doc.trim().length < 20 || running || refinePhase === "running") return;

    setRunning(true);
    setDone(false);
    setFirstInterrupted(false);
    setRequestError(null);
    setErrorTitle("Critique not started");
    for (const l of LENSES) updateLens(l.id, { status: "idle" });

    // Clear any previous refinement / questions
    setQuestions([]);
    setRefineToken(null);
    setAnswers({});
    setRefinePhase("none");
    setRefinedStates(idleStates());
    setRefineRequested([]);
    setGapsRecord(null);
    setShowFirst(true);

    const isIdea = mode === "idea";
    setIdeaRun(isIdea ? { doc, stage } : null);
    const body = isIdea ? { strategy_doc: doc, stage } : { strategy_doc: doc };

    const abort = new AbortController();
    abortRef.current = abort;

    const { error } = await streamCritique(body, abort.signal, LENSES, (event, payload) => {
      if      (event === "pass_started")   updateLens(payload.lens as LensId, { status: "running" });
      else if (event === "pass_completed") updateLens(payload.lens as LensId, { status: "done", result: payload.result as CriticPassResult });
      else if (event === "error")          updateLens(payload.lens as LensId, { status: "error", reason: payload.reason ?? "" });
      else if (event === "done") {
        if (isIdea) {
          setQuestions(Array.isArray(payload.questions) ? payload.questions : []);
          setRefineToken(typeof payload.refine_token === "string" ? payload.refine_token : null);
        }
      }
    });
    if (error) {
      setFirstInterrupted(true);
      setErrorTitle("Critique interrupted or failed");
      setRequestError(error);
    }
    setLensStates(prev => finishPending(prev, LENSES));
    setDone(true);
    setRunning(false);
  }

  function setAnswer(gap: string, next: AnswerState) {
    setAnswers(prev => ({ ...prev, [gap]: next }));
  }

  const answerFor = (q: Question) => answers[q.gap] ?? defaultAnswer();
  const canRefine = questions.some(q => hasContent(q, answerFor(q)));

  async function runRefine() {
    if (!ideaRun || !refineToken || running || refinePhase !== "none" || !canRefine) return;

    const payloadAnswers: object[] = [];
    const record: GapsRecord = { answered: [], skipped: [] };
    for (const q of questions) {
      const a = answerFor(q);
      if (a.skipped) {
        payloadAnswers.push({ gap: q.gap, skipped: true });
        record.skipped.push(q);
      } else if (hasContent(q, a)) {
        payloadAnswers.push({
          gap: q.gap,
          skipped: false,
          text: q.kind === "text" ? a.text.trim() : "",
          numbers: q.kind === "numbers"
            ? a.numbers
                .filter(r => r.label.trim())
                .map(r => ({ label: r.label.trim(), value: r.value.trim(), evidence: r.evidence }))
            : [],
        });
        record.answered.push({ question: q, excerpt: answerExcerpt(q, a) });
      }
    }
    if (record.answered.length === 0) return;
    const expected = LENSES.filter(l => record.answered.some(a => a.question.informs.includes(l.id)));
    if (!expected.length) return;

    setRequestError(null);
    setErrorTitle("Refinement not started");
    setRefinedStates(idleStates());
    setRefineRequested(expected);
    setGapsRecord(record);
    setShowFirst(false);
    setRefinePhase("running");

    const abort = new AbortController();
    abortRef.current = abort;

    let started = false;
    const { error, status } = await streamCritique(
      {
        strategy_doc: ideaRun.doc,
        stage: ideaRun.stage,
        refine: { token: refineToken, answers: payloadAnswers },
      },
      abort.signal,
      expected,
      (event, payload) => {
        if (event === "pass_started") {
          started = true;
          updateRefined(payload.lens as LensId, { status: "running" });
        }
        else if (event === "pass_completed") updateRefined(payload.lens as LensId, { status: "done", result: payload.result as CriticPassResult });
        else if (event === "error")          updateRefined(payload.lens as LensId, { status: "error", reason: payload.reason ?? "" });

      },
    );

    if (error) {
      setRequestError(error);
      if (started) {
        setErrorTitle("Refinement interrupted");
        setRefinedStates(prev => finishPending(prev, expected));
        setRefinePhase("done");
        setShowFirst(true);
      } else {
        // Nothing streamed: restore the first critique. A 409 means the refinement is gone for good.
        setRefinePhase(status === 409 ? "spent" : "none");
        setGapsRecord(null);
        setShowFirst(true);
      }
    } else {
      setRefinedStates(prev => finishPending(prev, expected));
      setRefinePhase("done");
      setShowFirst(true);
    }
  }

  const anyResults      = LENSES.some(l => lensStates[l.id].status !== "idle");
  const originalOutcome = summarizeCritique(lensStates, LENSES);
  const completedCount = originalOutcome.settled;

  const refinedActive = refineRequested;
  const refinedOutcome = summarizeCritique(refinedStates, refineRequested);
  const refinedCompleted = refinedOutcome.settled;
  const refinedTotal = refinedOutcome.total;
  const notRerun = LENSES.filter(l => !refineRequested.some(r => r.id === l.id));
  const showRefined = (refinePhase === "running" || refinePhase === "done") && gapsRecord !== null;
  const refinedExportable = refinePhase === "done" && refinedOutcome.successful > 0 && gapsRecord !== null;

  const firstCritique = (
    <>
      {/* Progress bar */}
      {anyResults && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Tag>{running ? "Running five lenses in parallel" : done ? firstInterrupted && originalOutcome.successful > 0 ? "Critique interrupted — results retained" : `Critique ${originalOutcome.label.toLowerCase()}` : "Finishing…"}</Tag>
            <p className="text-[11px] text-white/25 font-mono">{originalOutcome.successful}/{LENSES.length} succeeded · {completedCount}/{LENSES.length} finished</p>
          </div>
          <div className="h-px w-full bg-white/[0.06] rounded-full overflow-hidden">
            <div
              className="h-px bg-white/40 rounded-full transition-all duration-500 ease-out"
              style={{ width: `${(completedCount / LENSES.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {done && originalOutcome.successful === 0 && (
        <p role="alert" className="text-sm text-amber-300">No analysis succeeded. No critique can be exported. Check the lens errors and try again.</p>
      )}
      {/* Lens panels */}
      {anyResults && (
        <div className="space-y-3">
          {LENSES.map(lens => (
            <LensPanel key={lens.id} lens={lens} state={lensStates[lens.id]} />
          ))}
        </div>
      )}
    </>
  );

  return (
    <section id="product" className="py-20">
      <div className="mx-auto max-w-3xl px-6 space-y-8">
        {/* Section header */}
        <div>
          <Tag>Run a critique</Tag>
          <h2 className="mt-3 text-[28px] sm:text-[32px] font-semibold leading-tight tracking-[-0.02em] text-white">
            Paste your plan or your idea. Get five critics.
          </h2>
        </div>

        {/* Input card */}
        <div className="rounded-2xl border border-white/10 bg-[#111] overflow-hidden">
          {/* Mode switch */}
          <div className="px-6 pt-5">
            <div role="group" aria-label="Input mode" className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
              {([["plan", "I have a plan"], ["idea", "I only have an idea"]] as [Mode, string][]).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`rounded-lg px-4 py-1.5 text-[12px] font-semibold transition-all ${
                    mode === m ? "bg-white text-black" : "text-white/45 hover:text-white/75"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="px-6 pt-5 pb-4 border-b border-white/[0.06]">
            {mode === "plan" ? (
              <>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/30 mb-1">Strategy Document</p>
                <p className="text-[14px] font-semibold text-white/80">Describe what you&apos;re building</p>
                <p className="text-[11px] text-white/25 mt-0.5">Include: product, audience, pricing, growth strategy, and what makes it defensible.</p>
              </>
            ) : (
              <>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/30 mb-1">Your Idea</p>
                <p className="text-[14px] font-semibold text-white/80">Describe your idea in a few sentences</p>
                <p className="text-[11px] text-white/25 mt-0.5">Say who it is for, what it does, and anything you already know. Rough is fine.</p>
              </>
            )}
          </div>
          <div className="px-6 py-5">
            <textarea
              value={doc}
              onChange={e => setDoc(e.target.value.slice(0, 10000))}
              maxLength={10000}
              placeholder={mode === "plan"
                ? "Example:\n\nWe're building a $20/month AI tool that critiques startup strategy docs. Target: solo founders. Launch in 4 weeks. Growth via founder Twitter. Defensibility: proprietary critique framework."
                : "Example:\n\nAn app that helps small restaurants cut food waste by predicting what they will sell tomorrow. I think owners would pay a monthly fee, but I have not talked to any yet."}
              className="w-full h-40 resize-none bg-transparent text-[13px] text-white/80 placeholder-white/15 outline-none leading-relaxed"
            />
          </div>
          {mode === "idea" && (
            <div className="px-6 pb-5 space-y-2">
              <Tag>Where are you?</Tag>
              <div role="group" aria-label="Stage" className="flex flex-wrap gap-2">
                {STAGES.map(s => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={stage === s.id}
                    onClick={() => setStage(s.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-all ${
                      stage === s.id
                        ? "border-white/30 bg-white/10 text-white/90"
                        : "border-white/10 text-white/40 hover:text-white/70 hover:border-white/20"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center justify-between px-6 py-4 border-t border-white/[0.06] bg-white/[0.015]">
            <span className="text-[11px] text-white/20 font-mono">
              {doc.length > 0 ? `${doc.length.toLocaleString()} / 10,000 chars` : "min. 20 chars"}
            </span>
            <button
              onClick={runCritique}
              disabled={running || refinePhase === "running" || doc.trim().length < 20}
              className="flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-[13px] font-semibold text-black transition-all disabled:opacity-25 hover:opacity-90 active:scale-[0.98]"
            >
              {running
                ? <><span className="w-1.5 h-1.5 rounded-full bg-black/40 animate-pulse" />Analyzing…</>
                : "Run critique"}
            </button>
          </div>
        </div>

        {/* Request-level error (rate limit, validation, server down) */}
        {requestError && (
          <div role="alert" className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] px-5 py-4">
            <p className="text-[13px] font-semibold text-amber-200/90">{errorTitle}</p>
            <p className="mt-1 text-[12px] text-amber-100/60 leading-relaxed">{requestError}</p>
          </div>
        )}

        {/* Refined critique (above the first critique) */}
        {showRefined && gapsRecord && (
          <div className="space-y-4">
            <h3 className="text-[20px] font-semibold tracking-[-0.01em] text-white">Refined critique</h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Tag>{refinePhase === "running" ? "Re-running the lenses your answers affect" : `Refinement ${refinedOutcome.label.toLowerCase()}`}</Tag>
                <p className="text-[11px] text-white/25 font-mono">{refinedOutcome.successful}/{refinedTotal} succeeded · {refinedCompleted}/{refinedTotal} finished</p>
              </div>
              <div className="h-px w-full bg-white/[0.06] rounded-full overflow-hidden">
                <div
                  className="h-px bg-white/40 rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${refinedTotal > 0 ? (refinedCompleted / refinedTotal) * 100 : 0}%` }}
                />
              </div>
            </div>
            {refinedActive.length > 0 && (
              <div className="space-y-3">
                {refinedActive.map(lens => (
                  <LensPanel key={lens.id} lens={lens} state={refinedStates[lens.id]} />
                ))}
              </div>
            )}
            {refinePhase === "done" && notRerun.length > 0 && (
              <p className="text-[11px] text-white/30 leading-relaxed">
                {`Not re-run (your answers don't affect them): ${notRerun.map(l => l.label).join(", ")}. Their first-critique results below still stand.`}
              </p>
            )}
            {refinePhase === "done" && refinedOutcome.successful === 0 && (
              <p role="alert" className="text-sm text-amber-300">No refined analysis succeeded. The original critique remains available.</p>
            )}
            <GapsFilledBox record={gapsRecord} />
          </div>
        )}

        {/* First critique: plain layout unless a refinement exists */}
        {showRefined ? (
          anyResults && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[20px] font-semibold tracking-[-0.01em] text-white/80">First critique</h3>
                <button
                  type="button"
                  aria-expanded={showFirst}
                  onClick={() => setShowFirst(s => !s)}
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-[12px] font-semibold text-white/60 transition-all hover:bg-white/[0.07] hover:text-white"
                >
                  {showFirst ? "Hide first critique" : "Show first critique"}
                </button>
              </div>
              {showFirst && <div className="space-y-8">{firstCritique}</div>}
            </div>
          )
        ) : (
          firstCritique
        )}

        {/* Sharpen panel / free refinement used */}
        {ideaRun && done && originalOutcome.successful > 0 && !firstInterrupted && questions.length > 0 && refinePhase === "none" && (
          <SharpenPanel
            questions={questions}
            answers={answers}
            onChange={setAnswer}
            canSubmit={canRefine && refineToken !== null}
            busy={running}
            onSubmit={runRefine}
          />
        )}
        {ideaRun && refinePhase !== "none" && (
          <div className="rounded-2xl border border-white/[0.06] bg-[#0f0f0f] px-6 py-4">
            <p className="text-[12px] text-white/45 leading-relaxed">
              {"You've used this critique's free refinement. Start a new critique to refine again."}
            </p>
          </div>
        )}

        {/* Export actions: the refined critique when one exists, otherwise the first */}
        {refinedExportable && gapsRecord ? (
          <ExportBar
            lensStates={refinedStates}
            lenses={refineRequested}
            extras={{
              answered: gapsRecord.answered.map(a => a.question.text),
              skipped: gapsRecord.skipped.map(q => q.text),
            }}
          />
        ) : (
          done && originalOutcome.successful > 0 && refinePhase !== "running" && (
            <ExportBar lensStates={lensStates} />
          )
        )}
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────
// Footer
// ─────────────────────────────────────────────

function Footer() {
  return (
    <footer className="border-t border-white/[0.06] py-8">
      <div className="mx-auto max-w-3xl px-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/25">Veridex</span>
        </div>
        <p className="text-[11px] text-white/20">veridex.fyi</p>
      </div>
    </footer>
  );
}

// ─────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────

export default function Page() {
  function scrollToProduct() {
    document.getElementById("product")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <main className="min-h-screen text-white" style={{ background: "#0a0a0a", fontFamily: "var(--font-geist-sans)" }}>
      <Hero onTry={scrollToProduct} />
      <ProblemSection />
      <HowItWorks />
      <LensPreview />
      <DiffTable />
      <CtaBanner onTry={scrollToProduct} />
      <CritiqueProduct />
      <Footer />
    </main>
  );
}
