# Veridex security and rollout

Report concerns privately to the repository owner. Use synthetic examples. Never include keys, tokens, or submitted plans in issues or logs.

## Before release

- The Render service follows main. Test this branch against an isolated backend before merging. Use a separate test API key, set REFINE_SECRET to an independent random secret and leave EVAL_TOKEN unset on public deployments. Never expose these values to Next.js.
- Only the two production website origins are allowed by default. For development or isolated staging only, set VERIDEX_ALLOW_EXTRA_ORIGINS=1 and CORS_ALLOWED_ORIGINS to the exact comma-separated test origins. Remove obsolete preview entries. Point NEXT_PUBLIC_API_URL at the HTTPS staging backend before building.
- Run backend tests using a placeholder key, pip-audit against requirements.txt, then npm ci, npm audit, npm run lint and npm run build in frontend. Check both input modes, all five lenses, one refinement, export, interruption and quota errors in a browser. Verify the headers on the served site.
- Configure billing alerts, platform request limits and uptime checks. Monitor latency, errors, rejection counts and spend without recording submissions. Check provider retention and hosting logs before publishing privacy assurances.

## Boundaries

Per-process controls allow four active submissions, ten provider workers and a default 60 public submissions per hour. Signed token redemption and hourly counts use memory. Restarts clear state. Before scaling use shared atomic counters and token redemption with expiry. Browser origin restrictions do not authenticate API clients. Already running provider requests can finish after disconnect. The static page policy allows inline scripts for Next hydration. Plan a nonce or hash policy with browser validation.

If rollout fails, restore the previous known-good frontend and backend revisions together and recheck health and a synthetic critique. Rotate any suspected exposed credentials separately.

## Privacy release checks

- Keep the notice in draft until the operator confirms the controller identity and privacy@veridex.fyi receives external mail and can reply from the alias. Restrict inbox access and enable MFA.
- Confirm OpenAI sharing and retention settings, Render and Vercel access log periods, processing regions, provider agreements and UK transfer mechanisms. Record actual periods and applicable safeguards in the notice. Check no request bodies reach telemetry.
- Document the legitimate interests assessment, privacy request handling and correspondence retention. Review the notice before adding analytics, accounts, decision memory or outcome learning.
- With synthetic data, open the notice from both links, return to the original tab, run a critique and refinement, cancel clearing then confirm it. Verify draft, results and answers disappear.

## Privacy operations | 20 December 2026

Controller and case owner is Mahesh Reddy Pagadala, UK, confirmed by the operator. The release checklist applies to the existing service too. No live case records, customer material or contracts belong in this repository.

### Processing and legitimate interests assessment

- Visitors and contributors request a review. A submitted plan, mode, stage, optional answers and derived findings go through Render (Oregon) to OpenAI. The browser holds the results and makes local exports. No account, decision history or use for Veridex training. The API requests store=false. Confirm actual OpenAI project settings for both sharing and retention before relying on defaults.
- Purpose and necessity. Reviewing the supplied material requires its content. A generic checklist cannot provide the requested critique. A redacted summary is enough. No need for names, contact lists or client records. Short-lived IP counters prevent abuse and excessive costs without requiring accounts. A global quota alone lets one caller consume the service.
- Balance. A submitter expects analysis, but may not expect multiple provider calls, cross-border processing or retention. People mentioned in a plan may have no such expectation. Confidentiality, mistaken inferences and exposure are risks. Limit to voluntarily provided, redacted business material. Show the warning before submission, avoid body logs, minimise retention, offer objections and local clearing. Do not use for decisions about individuals. If third-party data is reported, assess indirect collection notice duties, removal and any exception individually. A warning is not a lawful basis for sensitive data.
- Provisional outcome. Ordinary redacted use and proportionate abuse controls appear supportable subject to provider verification and controller review. Assess high risk before deployment, including innovative AI and unexpected third-party data. Complete a DPIA if likely high risk. Reassess before memory, analytics, children’s services, profiling, model training or institutional uploads. Stop affected processing if residual high risk cannot be addressed.

### Daily inbox and incident routine

1. Check privacy mail daily including spam and other channels. External forwarding reached Spam in testing. Avoid blanket spam bypass. Verify a reply channel and MFA. Do not send a response containing case data to an unverified address.
2. Maintain a restricted case log with ID, received date, category, due date, owner, actions, outcome, deletion review and rationale. Keep contact details separately. Never request a full plan or identification by default. Verify proportionately only where necessary.
3. Recognise rights requests in plain language. Respond without undue delay, normally within one calendar month. Document any lawful timing adjustment. If complex or numerous requests require up to two extra months, explain within the first month. Search relevant mail, logs and processors. Protect third parties. Explain unavailable data, any refusal and ICO and court remedies. Assess objections individually and stop disputed processing unless justified.
4. Acknowledge a complaint within 30 days. Investigate without undue delay, give progress updates and explain the outcome and ICO escalation. Track concurrent rights requests on their own deadlines. On closure remove unnecessary attachments and duplicates. Review remaining records monthly and erase once no longer needed for accountability or an active dispute.
5. For possible breaches contain exposure, record awareness time, scope and likely harm, preserve minimal evidence and contact processors. Document every decision. Notify the ICO without undue delay and where feasible within 72 hours unless risk to people is unlikely. Inform affected people without undue delay if high risk unless an exception applies.

### Evidence still needed

Record dated decisions privately. Verify plan-specific log retention, telemetry and deletion, processor terms, subprocessors, legal entities and active UK transfer coverage for each route including Namecheap and Gmail. Vercel’s self-service terms reference its DPA but the DPA introduction names Enterprise. Resolve coverage. Check the UK Extension against the official participant list and covered data. For contractual safeguards verify execution, scope and transfer risk assessment. Reconcile the notice with the result. Complete the ICO fee assessment and record any exemption or registration.

- https://ico.org.uk/for-organisations/data-protection-fee/data-protection-fee-self-assessment/
- https://ico.org.uk/for-organisations/how-to-deal-with-data-protection-complaints/
- https://www.dataprivacyframework.gov/list
- https://render.com/dpa
- https://vercel.com/legal/dpa
- https://openai.com/policies/data-processing-addendum/

## Private browser integration

Run from the repository root in an isolated development checkout. Install backend requirements, pytest and httpx in a virtual environment. Install Playwright and Chromium for the browser test. Use a temporary self-signed localhost certificate and key outside the repository. Never deploy this build or the QA server.

1. In frontend, run npm ci and build with NEXT_PUBLIC_API_URL=https://localhost:8443. Start Next on 127.0.0.1 port 3178.
2. Run python qa/private_backend.py KEY_PATH CERT_PATH. This starts a loopback API with synthetic model calls, test credentials and a localhost origin.
3. Run python qa/private_browser.py. CHROMIUM_PATH optionally selects a local Chromium. The browser accepts the test certificate in an isolated context and blocks external requests. Check both modes, refinement, Markdown export, cancel and clear, storage and request counts.
4. Stop both processes, remove temporary certificate material and rebuild normally before release. This does not validate provider accuracy, production certificates, deployment settings or provider logs.

Counter identifiers are process-local pseudonyms. Infrastructure can still see addresses. Keep ASGI lifespan enabled for minute-by-minute housekeeping. Retain shared, expiring quotas as a prerequisite for horizontal scaling.
