# Official Stage 1 check

These are full outputs of the challenge's own checker, `conformance/check_site.mjs` from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (criteria 1.0.0), run against
the live site:

```bash
node conformance/check_site.mjs https://al-limite-agent.vercel.app/
```

| File | When | Result |
|---|---|---|
| `al-limite-agent-2026-12-22-site-funded.txt` | 22 December 2026, evening, after the site started paying for a small hosted model (`publisher_funded`) | **27 passed, 0 failed, 1 informational.** With no key of its own, the checker sent the page's request to the site's router and a real model answered (check P2). |
| `al-limite-agent-2026-12-22.txt` | 22 December 2026, afternoon, when the chat still needed the visitor's key | 26 passed, 0 failed, 2 informational. With no `CONFORMANCE_OTARI_API_KEY`, the checker skipped its real model request (P2). |

Neither run set `CONFORMANCE_OTARI_API_KEY`. The informational line left is P4: the page has no action marked
irreversible, so there is nothing for it to ask about.
