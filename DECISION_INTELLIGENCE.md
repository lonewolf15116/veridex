# Veridex decision intelligence roadmap

**What would change the decision?** Before adding features, measure whether Veridex surfaces a consequential risk that an experienced reviewer missed and that warrants a different action. Current evidence covers software behaviour only.

## First product experiment

Start with founders deciding whether to commit engineering time to a pilot. Record the proposed action, deadline, resource at risk, reversible alternative and evidence that would stop the commitment. Keep the current five lenses. Return at most three distinct risks, each with a supporting passage or missing observation, a plausible alternative explanation and the cheapest discriminating test. Never label user claims independently verified.

### Worked fictional case

A team plans to spend four weeks building rota software. Three owners liked the demo. A reviewer has already questioned willingness to pay. Repeating that concern earns no incremental credit. A different concern is that staff may still send changes by chat, forcing managers to maintain two rotas. Compare one mock scheduling cycle using each workflow. If the new workflow still requires duplicate reconciliation, revise the workflow before committing to a build. This example illustrates scoring and must stay out of the evaluation set.

## Proposed sequence and decision rules

1. **Private benchmark first.** Write 12 fictional cases across pricing, distribution, staffing and data quality. Include three cases where the key assumption is well supported. Lock case text, known issues, counterevidence and rubric before scoring. Keep answer keys out of prompts. Run the same model with a single critique prompt and with five lenses, matching total token budgets and top-three output limits. Record costs, latency, refusals and duplicate findings. No real submissions or paid runs by default.
2. **Evidence and adversarial review.** Build the smallest evidence table. Label each premise as supplied claim, calculation, inference or unknown. Pair each high-severity finding with what would disprove it. Test exact passage attribution and arithmetic. Require zero invented citations or fabricated measurements before a human pilot. If the generic prompt ties or wins, simplify and investigate.
3. **Human evaluation after separate clearance.** Use 30 fresh cases with at least two experienced reviewers per case. Record each reviewer’s unaided risks and decision first. Randomly allocate one reviewer per case to each output, balance order across reviewers and hide system identity. Capture revised action and rationale. Have two independent blinded judges score novelty relative to that reviewer, factual support and materiality. Resolve disagreements before unblinding. Count omissions, failures and unhelpful switches.
4. **Scenario simulator only after evidence quality holds.** Vary measured inputs and explicit assumptions separately. Show ranges and reversal thresholds. Check calculations against hand-worked examples. Do not invent probabilities. Stop if conclusions depend on unavailable inputs.
5. **Decision memory only by explicit opt-in.** Begin with a user-held export of decision, forecast, alternatives and review date. Before server storage require access isolation, retention limits, export and deletion tests, processor review and a fresh privacy impact assessment. No silent collection or training.
6. **Adaptive evaluation last.** Compare recorded predictions with later observations on a time-separated holdout. Track missing outcomes and selection bias. Ship changes only if they outperform a frozen baseline without worsening false alarms or privacy. Keep rollback available.

## How to score

Primary measure is the fraction of assigned reviews with at least one distinct, supported risk absent from the unaided list that judges agree could change scope, timing, spend or the go/no-go decision. Missing output scores zero. Separately report actual justified changes, unsupported severe claims per displayed finding, duplicate rate, minutes and cost per useful review. Compare paired case differences with uncertainty intervals. Record and report ties.

Proposed pilot thresholds, to freeze before collection, are at least 10 percentage points of incremental yield over the generic baseline, at most 5% unsupported severe findings and no increase in harmful switches. If met, proceed to a larger independently evaluated study. A small pilot cannot establish better outcomes. Stop and revise on invented evidence or privacy incidents. Register an outcome measure before claiming improved decisions.

## Steady Aim Loop

Aim defines the decision. Protect defines loss limits. Prepare separates facts and assumptions. Diagnose identifies failure paths. Reframe proposes alternatives. Orchestrate assigns owners and dependencies. Test defines falsifiers. Decide records the choice. Compound checks the outcome later. Evaluate this structure separately against the same five lenses without the loop before attributing any improvement to it.
