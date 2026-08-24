# Barrister AI Search — Demo

A working demo of natural-language, AI-powered search over the Greens List
barrister directory. Built from the real exported barrister JSON (449
usable profiles after cleaning).

## How it works

```
User query
   │
   ▼
1. Parse query (Claude, or heuristic fallback)
   → structured filters: practice area, years, seniority, gender, mediator
   │
   ▼
2. Hybrid retrieval (BM25 keyword search + structured filter boosts)
   → top 20 candidates from 449 profiles
   │
   ▼
3. Rerank + explain (Claude, or heuristic fallback)
   → top ~8 results, each with a grounded "why this match" explanation
   │
   ▼
Results shown to user
```

This mirrors the real architecture discussed earlier, with one deliberate
simplification: **BM25 keyword search instead of vector embeddings.** BM25
needs no external embedding API or vector database, so the demo runs with
zero paid services. In production you'd swap `utils/searchEngine.js`'s
`search()` for a real embeddings + vector DB lookup (Pinecone, Weaviate,
pgvector) — the rest of the pipeline (parse → retrieve → rerank/explain)
stays the same.

## Two modes

- **No `ANTHROPIC_API_KEY` set:** runs in heuristic fallback mode. Query
  parsing uses regex/keyword rules, and "why this match" is the most
  relevant sentence extracted from the bio. Fully functional, just not
  "smart" — this is what you're seeing if you haven't added a key yet.
- **`ANTHROPIC_API_KEY` set:** query parsing and result explanations are
  done by Claude. This is the real point of the demo — try the same
  queries in both modes and compare.

## Running it

```bash
npm install
npm run prepare-data   # cleans data/barristers-raw.json -> data/barristers-clean.json
                        # (already run once; re-run if you replace the raw file)
cp .env.example .env
# edit .env and add your ANTHROPIC_API_KEY to enable live Claude search
npm start
```

Then open http://localhost:3000

## Files

- `data/prepare-data.js` — strips HTML from Salesforce export fields, parses
  years of experience, and tags practice areas from bio text using a fixed
  vocabulary (`data/barristers-clean.json` is the output, committed so the
  demo runs without a build step).
- `utils/parseQuery.js` — **pipeline step 1.** Turns the free-text query
  into structured JSON filters. Claude call + heuristic fallback.
- `utils/searchEngine.js` — **pipeline step 2.** BM25 keyword scoring over
  bios, boosted by structured filter matches (practice area, years,
  seniority, gender, mediator).
- `utils/summarize.js` — **pipeline step 3.** Sends the shortlist to Claude
  to rerank and explain each match, strictly grounded in the profile text
  provided (the prompt explicitly forbids inventing expertise). Heuristic
  fallback extracts the most relevant sentence instead.
- `server.js` — Express API wiring the three steps together
  (`POST /api/search`).
- `public/` — plain HTML/CSS/JS frontend.

## Known simplifications (for a real production build)

- **Swap BM25 for real embeddings.** BM25 misses paraphrases the way
  vector search wouldn't (e.g. "workplace discrimination" not always
  surfacing every "employment law" profile top-ranked). Add an embeddings
  step (OpenAI, Voyage, or Claude-adjacent options) and a vector DB.
- **Cache the query parse + embeddings.** Right now every search re-embeds
  nothing (BM25 index is in-memory and rebuilt per request) — fine for 449
  records, not for a much larger bar.
- **Add real filters to the UI** (seniority/type/gender dropdowns) so users
  can combine AI search with the existing structured filters, per the
  original design — don't replace one with the other.
- **Rate-limit / cache Claude calls** in production, and consider a smaller/
  faster model for the query-parsing step since it's a simple extraction
  task.
- **Never let the LLM see or output anything not grounded in the profile
  text** — this matters more here than usual, since these are real
  practicing barristers and an invented claim about their expertise is a
  real liability, not just a UX bug.
