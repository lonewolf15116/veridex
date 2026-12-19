"use client";

import { useState } from "react";

const lenses = [
  { name: "Pre-Mortem", description: "Imagine the plan failed. Identify what went wrong.", finding: "A fragile causal assumption", detail: "The strategy assumes falling open interest and a price spike will reliably predict mean reversion. That link proved fragile.", question: "Can labelled, out-of-sample events show when this setup works and when it fails?" },
  { name: "Unit Economics", description: "Examine whether the numbers support the business.", finding: "No per-customer cost breakdown", detail: "Revenue projections and a $49/month price were provided, but serving costs, acquisition, churn and payback were missing.", question: "What are the monthly infrastructure costs at 500 and 5,000 subscribers?" },
  { name: "Adversarial Competitor", description: "Consider how a capable rival could undermine the plan.", finding: "The edge is easy to replicate", detail: "The core strategy uses a rule on public data, without proprietary data or a distribution moat.", question: "What would prevent a larger platform from offering an equivalent signal for free?" },
  { name: "Execution Risk", description: "Find the operational weaknesses between plan and reality.", finding: "A single point of failure", detail: "The plan relies on one server and one operator for a live, leveraged, multi-asset system.", question: "What redundancy and monitoring will you have before launch?" },
  { name: "Evidence Audit", description: "Challenge the quality, timing and provenance of evidence.", finding: "Possible look-ahead in the backtest", detail: "The open-interest series may not have been available when the strategy acted on it. The original result could be reading the future.", question: "Do the returns survive if every five-minute input is lagged by one full bar?" },
] as const;

const audiences = [
  { name: "Founders", title: "Test the idea before you build.", copy: "Challenge your pitch, business model or go-to-market plan while it is still inexpensive to change." },
  { name: "Consultants", title: "Bring a second perspective.", copy: "Interrogate recommendations, uncover weak assumptions and prepare sharper questions for client discussions." },
  { name: "Investors", title: "Ask better diligence questions.", copy: "Explore the risks and unsupported claims in a business plan before committing to deeper due diligence." },
] as const;

function Logo() {
  return <a className="v-logo" href="#top" aria-label="Veridex home"><span className="v-mark" aria-hidden="true"><i /><i /><i /></span><span>veridex<span className="v-logo-dot">.</span></span></a>;
}

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <span aria-hidden="true" className="v-arrow">{diagonal ? "↗" : "→"}</span>;
}

export function PremiumLanding({ onTry }: { onTry: () => void }) {
  const [selected, setSelected] = useState(4);
  const active = lenses[selected];

  return (
    <div className="v-land" id="top">
      <header className="v-header">
        <div className="v-wrap v-nav">
          <Logo />
          <nav aria-label="Main navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#example">Example analysis</a>
            <a href="#use-cases">Use cases</a>
          </nav>
          <button className="v-btn v-btn-small" onClick={onTry}>Try Veridex <Arrow diagonal /></button>
        </div>
      </header>

      <section className="v-wrap v-hero" aria-labelledby="hero-title">
        <div className="v-hero-copy">
          <p className="v-eyebrow"><span className="v-status-dot" /> AI-powered strategy review</p>
          <h1 id="hero-title">Before you commit,<br /><em>challenge the plan.</em></h1>
          <p className="v-hero-text">Turn a business idea, pitch or strategy into a structured critique. Five independent analytical lenses find the assumptions you haven&apos;t tested and the questions you need to answer.</p>
          <div className="v-actions">
            <button className="v-btn" onClick={onTry}>Run a free critique <Arrow /></button>
            <a className="v-secondary" href="#example">See an example <Arrow diagonal /></a>
          </div>
          <p className="v-fine">No account needed. Works with a full plan or just an idea.</p>
        </div>
        <div className="v-hero-visual">
          <div className="v-visual-top"><span><span className="v-live-dot" /> STRATEGY UNDER REVIEW</span><span>5 PERSPECTIVES</span></div>
          <div className="v-lens-art" aria-hidden="true">
            <div className="v-orbit v-orbit-outer" /><div className="v-orbit v-orbit-inner" />
            <div className="v-beam v-beam-a" /><div className="v-beam v-beam-b" />
            <div className="v-optic v-optic-1" /><div className="v-optic v-optic-2" /><div className="v-optic v-optic-3" /><div className="v-optic v-optic-4" /><div className="v-optic v-optic-5" />
            <div className="v-focus-point" />
            <span className="v-art-label v-art-input">YOUR PLAN</span><span className="v-art-label v-art-output">FINDINGS</span>
          </div>
          <div className="v-visual-report">
            <div className="v-report-meta"><span>Example · Evidence audit</span><span className="v-severity"><span /> Critical finding</span></div>
            <p>What if the evidence is wrong?</p>
            <div className="v-report-footer"><span>Question the assumptions, not just the outcome.</span><a href="#example" aria-label="Read the real example"><Arrow diagonal /></a></div>
          </div>
        </div>
      </section>

      <div className="v-wrap v-proof-line">
        <span>One plan. Five analytical lenses.</span>
        <div>{lenses.map(lens => <span key={lens.name}>{lens.name}</span>)}</div>
      </div>

      <section id="how-it-works" className="v-wrap v-section v-how">
        <div className="v-section-head"><p className="v-kicker">How it works</p><h2>Make your thinking<br /><em>stand up to scrutiny.</em></h2><p>From the first assumption to the hardest question, Veridex gives you a structured way to examine a decision.</p></div>
        <div className="v-steps">
          <article><div className="v-step-symbol v-symbol-sheet" aria-hidden="true"><i/><i/><i/></div><h3>Share your plan.</h3><p>Paste a strategy document, draft pitch or a few sentences describing an idea.</p></article>
          <article><div className="v-step-symbol v-symbol-lenses" aria-hidden="true"><i/><i/><i/></div><h3>Challenge it from five angles.</h3><p>Specialised critics examine failure modes, economics, competition, execution and evidence in parallel.</p></article>
          <article><div className="v-step-symbol v-symbol-result" aria-hidden="true"><i/><i/><i/></div><h3>Know what to investigate.</h3><p>Get ranked findings and specific questions. Use the results to decide what needs more evidence.</p></article>
        </div>
      </section>

      <section id="example" className="v-example">
        <div className="v-wrap v-section">
          <div className="v-example-heading"><div><p className="v-kicker">A real Veridex example</p><h2>One question changed<br />the conclusion.</h2></div><p>In a trading strategy review, Veridex flagged a timing problem in the backtest data. The corrected test produced a very different result.</p></div>
          <div className="v-case">
            <div className="v-case-metrics">
              <div><span>Original backtest return</span><strong>+52.9%</strong></div><span className="v-case-arrow" aria-hidden="true">→</span><div><span>After correcting data timing</span><strong>−1.6%</strong></div>
              <p>One documented example, not a guarantee of future results.</p>
            </div>
            <div className="v-demo">
              <div className="v-demo-top"><div><span className="v-small-mark" aria-hidden="true">V</span><span>Strategy critique</span></div><span>Example output</span></div>
              <div className="v-demo-body">
                <div className="v-lens-list" role="group" aria-label="Explore the five critique perspectives">
                  {lenses.map((lens, index) => <button key={lens.name} aria-pressed={selected === index} onClick={() => setSelected(index)}><span className="v-lens-index">0{index + 1}</span><span>{lens.name}</span><Arrow /></button>)}
                </div>
                <div className="v-finding" aria-live="polite" key={active.name}>
                  <div className="v-finding-meta"><span>{active.name}</span><span className="v-severity"><span /> Critical</span></div>
                  <h3>{active.finding}</h3><p>{active.detail}</p>
                  <div className="v-question"><span>QUESTION TO ANSWER</span><p>{active.question}</p></div>
                </div>
              </div>
              <div className="v-demo-foot">Condensed excerpts from the same strategy review. <span>AI analysis requires human verification.</span></div>
            </div>
          </div>
        </div>
      </section>

      <section id="use-cases" className="v-wrap v-section v-use">
        <div className="v-section-head"><p className="v-kicker">Who it&apos;s for</p><h2>For decisions that<br /><em>deserve a second look.</em></h2></div>
        <div className="v-audiences">{audiences.map(a => <article key={a.name}><p className="v-audience-label">{a.name}</p><h3>{a.title}</h3><p>{a.copy}</p><button onClick={onTry} className="v-audience-link">Try a critique <Arrow diagonal /></button></article>)}</div>
      </section>

      <section className="v-wrap v-invitation">
        <div><h2>What haven&apos;t you questioned yet?</h2><p>You bring the plan. Veridex brings the questions.</p></div>
        <button className="v-btn" onClick={onTry}>Get started <Arrow /></button>
      </section>
    </div>
  );
}

export function PremiumFooter() {
  return <footer className="v-footer"><div className="v-wrap v-footer-inner"><Logo /><p>Strategy critique, not a substitute for judgment.</p><a href="#top">Back to top ↑</a></div><div className="v-wrap v-footer-bottom"><span>Veridex · veridex.fyi</span><span>Veridex sends your text to OpenAI for analysis. OpenAI may retain content for abuse monitoring.</span></div></footer>;
}
