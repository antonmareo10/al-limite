# Official Stage 1 check

`al-limite-agent-2026-12-22.txt` is the full output of the challenge's own checker, `conformance/check_site.mjs` from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (criteria 1.0.0), run on
22 December 2026 against the live site:

```bash
node conformance/check_site.mjs https://al-limite-agent.vercel.app/
```

Result: **26 checks passed, 0 failed, 2 informational.** The run had no `CONFORMANCE_OTARI_API_KEY`, so the
checker skipped its one real model request (it says so in the output). The live run on a hosted model is
described in the main README.
