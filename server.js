require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');

const { parseQuery } = require('./utils/parseQuery');
const { search } = require('./utils/searchEngine');
const { summarizeResults } = require('./utils/summarize');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const records = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'data', 'barristers-clean.json'), 'utf8')
);

app.get('/api/status', (req, res) => {
  res.json({
    barristerCount: records.length,
    llmEnabled: Boolean(process.env.ANTHROPIC_API_KEY),
  });
});

app.post('/api/search', async (req, res) => {
  const { query } = req.body;
  if (!query || !query.trim()) {
    return res.status(400).json({ error: 'query is required' });
  }

  try {
    // Step 1: parse the natural language query into structured filters
    const parsed = await parseQuery(query);

    // Step 2: hybrid retrieval — BM25 keyword score + structured filter boosts
    const candidates = search(records, parsed, query, 20);

    // Step 3: LLM reranks the shortlist and explains each match
    const { results: explained, mode } = await summarizeResults(candidates, query, parsed);

    // stitch explanations back onto full candidate records, preserving LLM's rank order
    const byId = new Map(candidates.map((c) => [c.id, c]));
    const results = explained
      .map((e) => {
        const record = byId.get(e.id);
        if (!record) return null;
        return {
          id: record.id,
          name: record.name,
          yearsExperience: record.yearsExperience,
          practiceAreas: record.practiceAreas,
          gender: record.gender,
          photo: record.photo,
          profileUrl: record.profileUrl,
          whyMatch: e.whyMatch,
        };
      })
      .filter(Boolean);

    res.json({
      query,
      parsed,
      resultCount: results.length,
      candidatesConsidered: candidates.length,
      summarizeMode: mode,
      results,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'search failed', detail: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Barrister AI search demo running at http://localhost:${PORT}`);
  console.log(`Loaded ${records.length} barrister records`);
  console.log(
    process.env.ANTHROPIC_API_KEY
      ? 'ANTHROPIC_API_KEY found — using live Claude calls for query parsing + summarization'
      : 'No ANTHROPIC_API_KEY set — running in heuristic fallback mode (see .env.example)'
  );
});
