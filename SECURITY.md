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
