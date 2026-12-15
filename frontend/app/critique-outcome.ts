export type Severity = "low" | "medium" | "high" | "critical";

export interface Flaw {
  title: string;
  severity: Severity;
  description: string;
  question: string;
  gap?: string | null;
}

export interface CriticPassResult {
  lens: string;
  summary: string;
  flaws: Flaw[];
}

export type LensState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "done"; result: CriticPassResult }
  | { status: "error"; reason: string };

export type LensId =
  | "pre_mortem"
  | "unit_economics"
  | "adversarial_competitor"
  | "execution_risk"
  | "evidence_audit";


export interface LensDefinition { id: LensId; tag: string; label: string; description: string }
export interface ExportExtras { answered: string[]; skipped: string[] }
export const GAPS_NOTE = "This is a record of what you added. Whether it changes the verdict is shown by the refined critique above, not by this list.";

export function summarizeCritique(states: Record<LensId, LensState>, lenses: readonly LensDefinition[]) {
  const successful = lenses.filter(l => states[l.id].status === "done").length;
  const failed = lenses.filter(l => states[l.id].status === "error").length;
  const total = lenses.length;
  const settled = successful + failed;
  const label = successful === 0 ? "Failed" : successful === total ? "Complete" : "Partial";
  return { successful, failed, total, settled, label,
    exportLabel: `${label} critique — ${successful}/${total} requested lenses succeeded.` };
}

export function finishPending(states: Record<LensId, LensState>, lenses: readonly LensDefinition[]) {
  const next = { ...states };
  for (const l of lenses) {
    if (next[l.id].status === "idle" || next[l.id].status === "running") {
      next[l.id] = { status: "error", reason: "Analysis did not finish. Try running a new critique." };
    }
  }
  return next;
}

export function validResult(value: unknown, lens: string): value is CriticPassResult {
  if (!value || typeof value !== "object") return false;
  const r = value as CriticPassResult;
  return r.lens === lens && typeof r.summary === "string" && r.summary.trim().length > 0
    && Array.isArray(r.flaws) && r.flaws.every(f => f && typeof f.title === "string"
      && typeof f.description === "string" && typeof f.question === "string"
      && ["low", "medium", "high", "critical"].includes(f.severity));
}

/** Parse complete SSE frames, tolerate arbitrary chunk boundaries and CRLF. */
export class CritiqueEvents {
  private buffer = "";
  private terminal = new Set<string>();
  private started = new Set<string>();
  private ended = false;
  constructor(private expected: readonly string[], private emit: (event: string, payload: Record<string, unknown>) => void) {}
  push(chunk: string) {
    this.buffer += chunk;
    let separator: RegExpExecArray | null;
    while ((separator = /\r?\n\r?\n/.exec(this.buffer))) {
      const part = this.buffer.slice(0, separator.index);
      this.buffer = this.buffer.slice(separator.index + separator[0].length);
      const lines = part.split(/\r?\n/);
      const event = lines.find(l => l.startsWith("event:"))?.slice(6).trim();
      const data = lines.filter(l => l.startsWith("data:")).map(l => l.slice(5).replace(/^ /, "")).join("\n");
      if (!event && !data) continue;
      if (!event || !data || this.ended) throw new Error("Invalid critique stream");
      const payload: unknown = JSON.parse(data);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Invalid critique payload");
      const p = payload as Record<string, unknown>;
      if (event === "done") {
        if (this.expected.some(l => !this.terminal.has(l))) throw new Error("Critique ended before all requested lenses finished");
        this.ended = true;
      } else {
        const lens = p.lens;
        if (typeof lens !== "string" || !this.expected.includes(lens) || this.terminal.has(lens)) throw new Error("Invalid lens event");
        if (event === "pass_started") {
          if (this.started.has(lens)) throw new Error("Duplicate start event");
          this.started.add(lens);
        } else if (event === "pass_completed" || event === "error") {
          if (!this.started.has(lens)) throw new Error("Lens finished before starting");
          if (event === "pass_completed" && !validResult(p.result, lens)) throw new Error("Invalid analysis result");
          this.terminal.add(lens);
        } else throw new Error("Unknown critique event");
      }
      this.emit(event, p);
    }
  }
  finish() {
    if (!this.ended || this.buffer.trim()) throw new Error("Critique stream interrupted");
  }
}

export function critiqueToPlainText(
  lensStates: Record<LensId, LensState>,
  lenses: readonly LensDefinition[],
  extras?: ExportExtras
): string | null {
  const outcome = summarizeCritique(lensStates, lenses);
  if (!outcome.successful || outcome.settled !== outcome.total) return null;
  const lines: string[] = [extras ? "VERIDEX REFINED CRITIQUE" : "VERIDEX CRITIQUE", "═".repeat(60), ""];
  lines.push(outcome.exportLabel, "");
  for (const lens of lenses) {
    const state = lensStates[lens.id];
    if (state.status !== "done") {
      lines.push(`${lens.label}: analysis unavailable`, "");
      continue;
    }
    const r = state.result;
    lines.push(`${lens.tag} · ${lens.label.toUpperCase()}`);
    lines.push("─".repeat(40));
    lines.push(r.summary);
    lines.push("");
    for (const flaw of r.flaws) {
      lines.push(`[${flaw.severity.toUpperCase()}] ${flaw.title}`);
      lines.push(flaw.description);
      lines.push(`→ ${flaw.question}`);
      lines.push("");
    }
    lines.push("");
  }
  if (extras) {
    lines.push("GAPS YOU FILLED", "─".repeat(40), GAPS_NOTE, "");
    for (const t of extras.answered) lines.push(`• ${t}`);
    if (extras.skipped.length > 0) {
      lines.push("", "Skipped:");
      for (const t of extras.skipped) lines.push(`• ${t}`);
    }
    lines.push("", "");
  }
  lines.push(`Generated by Veridex · veridex.fyi`);
  return lines.join("\n");
}

export function critiqueToMarkdown(
  lensStates: Record<LensId, LensState>,
  lenses: readonly LensDefinition[],
  extras?: ExportExtras
): string | null {
  const outcome = summarizeCritique(lensStates, lenses);
  if (!outcome.successful || outcome.settled !== outcome.total) return null;
  const lines: string[] = [extras ? "# Veridex Refined Critique" : "# Veridex Critique", ""];
  lines.push(outcome.exportLabel, "");
  for (const lens of lenses) {
    const state = lensStates[lens.id];
    if (state.status !== "done") {
      lines.push(`## ${lens.label}`, "Analysis unavailable.", "");
      continue;
    }
    const r = state.result;
    lines.push(`## ${lens.label}`);
    lines.push(`> ${r.summary}`);
    lines.push("");
    for (const flaw of r.flaws) {
      lines.push(`### \`${flaw.severity.toUpperCase()}\` ${flaw.title}`);
      lines.push(flaw.description);
      lines.push("");
      lines.push(`**Key question:** ${flaw.question}`);
      lines.push("");
    }
  }
  if (extras) {
    lines.push("## Gaps you filled");
    lines.push(`> ${GAPS_NOTE}`);
    lines.push("");
    for (const t of extras.answered) lines.push(`- ${t}`);
    if (extras.skipped.length > 0) {
      lines.push("", "**Skipped**", "");
      for (const t of extras.skipped) lines.push(`- ${t}`);
    }
    lines.push("");
  }
  lines.push("---");
  lines.push("*Generated by [Veridex](https://veridex.fyi)*");
  return lines.join("\n");
}

