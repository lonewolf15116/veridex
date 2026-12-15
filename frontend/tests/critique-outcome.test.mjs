import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Test the actual source without starting Next.js or calling a model provider.
const source = readFileSync(new URL("../app/critique-outcome.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  reportDiagnostics: true,
});
assert.equal((compiled.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
const { summarizeCritique, finishPending, critiqueToPlainText, critiqueToMarkdown, CritiqueEvents } =
  await import("data:text/javascript;base64," + Buffer.from(compiled.outputText).toString("base64"));

const ids = ["pre_mortem", "unit_economics", "adversarial_competitor", "execution_risk", "evidence_audit"];
const lenses = ids.map((id, i) => ({ id, tag: "LENS " + (i + 1), label: id, description: "" }));
const result = lens => ({ lens, summary: "A substantive critique", flaws: [{ title: "Risk", description: "Evidence needed", question: "What evidence?", severity: "high" }] });
const state = status => Object.fromEntries(ids.map(id => [id,
  status === "done" ? { status, result: result(id) } : status === "error" ? { status, reason: "Provider unavailable" } : { status }]));
const serialize = [critiqueToPlainText, critiqueToMarkdown];
const frame = (name, payload, newline = "\n") => "event: " + name + newline + "data: " + JSON.stringify(payload) + newline + newline;
const success = lens => frame("pass_started", { lens }) + frame("pass_completed", { lens, result: result(lens) });
const failure = lens => frame("pass_started", { lens }) + frame("error", { lens, reason: "Provider unavailable" });

test("all failed: no empty export, even with refinement extras", () => {
  const s = state("error");
  assert.equal(summarizeCritique(s, lenses).label, "Failed");
  assert.equal(summarizeCritique(s, lenses).successful, 0);
  for (const fn of serialize) {
    assert.equal(fn(s, lenses), null);
    assert.equal(fn(s, lenses, { answered: ["Question"], skipped: [] }), null);
  }
});

test("full success: both formats include all actual analyses", () => {
  const s = state("done");
  assert.equal(summarizeCritique(s, lenses).label, "Complete");
  for (const fn of serialize) {
    const text = fn(s, lenses);
    assert.match(text, /5\/5 requested lenses succeeded/);
    assert.equal(text.match(/A substantive critique/g).length, 5);
    assert.doesNotMatch(text, /analysis unavailable/i);
  }
});

test("partial success: explicit coverage and names of missing lenses", () => {
  const s = state("error");
  s.pre_mortem = { status: "done", result: result("pre_mortem") };
  for (const fn of serialize) {
    const text = fn(s, lenses);
    assert.match(text, /Partial critique — 1\/5 requested lenses succeeded/);
    assert.match(text, /A substantive critique/);
    assert.equal(text.match(/analysis unavailable/gi).length, 4);
    for (const id of ids.slice(1)) assert.ok(text.includes(id));
    assert.doesNotMatch(text, /Provider unavailable/);
  }
});

test("pending requests cannot export; interrupted requests preserve completed results", () => {
  const s = state("idle");
  s.pre_mortem = { status: "done", result: result("pre_mortem") };
  s.unit_economics = { status: "running" };
  for (const fn of serialize) assert.equal(fn(s, lenses), null);
  const finished = finishPending(s, lenses);
  assert.equal(finished.pre_mortem, s.pre_mortem);
  assert.equal(s.unit_economics.status, "running");
  assert.equal(summarizeCritique(finished, lenses).failed, 4);
  for (const fn of serialize) assert.match(fn(finished, lenses), /Partial critique/);
});

test("refinement uses only requested lenses and does not mislabel untouched lenses", () => {
  const s = state("idle");
  s.pre_mortem = { status: "done", result: result("pre_mortem") };
  const subset = lenses.slice(0, 2);
  const finished = finishPending(s, subset);
  assert.equal(finished.evidence_audit.status, "idle");
  for (const fn of serialize) {
    const text = fn(finished, subset, { answered: ["Answered"], skipped: ["Skipped question"] });
    assert.match(text, /1\/2 requested lenses succeeded/);
    assert.match(text, /unit_economics/);
    assert.doesNotMatch(text, /evidence_audit/);
    assert.match(text, /Answered/);
  }
  assert.equal(summarizeCritique(s, subset.slice(0, 1)).label, "Complete");
});

test("all failure SSE is a valid terminal stream but not a successful critique", () => {
  const events = [];
  const parser = new CritiqueEvents(ids, (e, p) => events.push([e, p]));
  parser.push(ids.map(failure).join("") + frame("done", {}));
  parser.finish();
  assert.equal(events.filter(([e]) => e === "error").length, 5);
  assert.equal(events.filter(([e]) => e === "pass_completed").length, 0);
});

test("mixed SSE accepts interleaving, arbitrary chunk boundaries and CRLF", () => {
  const events = [];
  const parser = new CritiqueEvents(ids.slice(0, 2), (e, p) => events.push([e, p]));
  const text = (frame("pass_started", { lens: ids[0] }) + frame("pass_started", { lens: ids[1] }) +
    frame("error", { lens: ids[1], reason: "unavailable" }) +
    frame("pass_completed", { lens: ids[0], result: result(ids[0]) }) + frame("done", {})).replaceAll("\n", "\r\n");
  for (const char of text) parser.push(char);
  parser.finish();
  assert.deepEqual(events.map(([e]) => e), ["pass_started", "pass_started", "error", "pass_completed", "done"]);
});

test("missing terminal event is not success, even when all results arrived", () => {
  const parser = new CritiqueEvents([ids[0]], () => {});
  parser.push(success(ids[0]));
  assert.throws(() => parser.finish(), /interrupted/);
});

test("premature done is rejected; previous successful result retained by consumer", () => {
  const events = [];
  const parser = new CritiqueEvents(ids.slice(0, 2), (e, p) => events.push([e, p]));
  parser.push(success(ids[0]));
  assert.throws(() => parser.push(frame("done", {})), /before all requested/);
  assert.equal(events.filter(([e]) => e === "pass_completed").length, 1);
});

test("invalid JSON, wrong lens result, duplicate terminal and unknown lens rejected", () => {
  assert.throws(() => new CritiqueEvents([ids[0]], () => {}).push("event: done\ndata: invalid\n\n"));
  const p = new CritiqueEvents([ids[0]], () => {});
  p.push(frame("pass_started", { lens: ids[0] }));
  assert.throws(() => p.push(frame("pass_completed", { lens: ids[0], result: result(ids[1]) })), /Invalid analysis/);
  const dup = new CritiqueEvents([ids[0]], () => {});
  dup.push(success(ids[0]));
  assert.throws(() => dup.push(frame("error", { lens: ids[0] })), /Invalid lens/);
  assert.throws(() => new CritiqueEvents([ids[0]], () => {}).push(success(ids[1])), /Invalid lens/);
});

test("empty summary or malformed flaw cannot be counted as successful", () => {
  for (const invalid of [{ ...result(ids[0]), summary: "" }, { ...result(ids[0]), flaws: [{ severity: "bad" }] }]) {
    const p = new CritiqueEvents([ids[0]], () => {});
    p.push(frame("pass_started", { lens: ids[0] }));
    assert.throws(() => p.push(frame("pass_completed", { lens: ids[0], result: invalid })), /Invalid analysis/);
  }
});
