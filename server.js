const express = require('express');
const cors = require('cors');
const axios = require('axios');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const SERP_API_KEY   = process.env.SERP_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// ── 9 STANDARD ADVERSE SEARCH STRINGS ──
const ADVERSE_STRINGS = [
  { id:1, label:'Criminal / Legal Terms',
    keywords:'abuse OR accuse OR acquit OR allege OR apprehend OR arraign OR arrest OR assault OR bankrupt OR breach OR bribe OR censure OR charge OR convict OR contraband OR corrupt OR counterfeit OR crime OR deceive OR deception OR defraud OR deprave' },
  { id:2, label:'Investigation / Law Enforcement',
    keywords:'investigation OR "public hearing" OR ban OR murder OR bribe OR rape OR rob OR theft OR charged OR mob OR jail OR victim OR underworld OR terrorist OR sue OR "legal notice" OR defendant' },
  { id:3, label:'Regulatory / Compliance',
    keywords:'protest OR penalized OR probed OR criminal OR crime OR abuse OR strike OR accident OR manipulated OR manipulation OR downfall OR loss OR abscond OR lobbying OR compliance OR prison OR imprisoned OR warn OR terminate' },
  { id:4, label:'Termination / Misconduct',
    keywords:'termination OR inquiry OR inquired OR misbehaved OR sacked OR resigned OR "forced resignation" OR resign OR complain OR warrant OR arrested' },
  { id:5, label:'Fraud / Unethical Conduct',
    keywords:'plaintiff OR fraudulent OR unethical OR evade OR evasion OR killed OR killer OR corrupt OR culprit OR disgrace OR tarnish OR breach OR false' },
  { id:6, label:'Organised Crime / Insolvency',
    keywords:'misrepresent OR cartel OR bankrupt OR insolvent OR insolvency OR gang OR smuggle OR "black marketing" OR kidnap OR fake OR malpractice OR suspend OR suspect OR guilty OR ransom OR extortion OR remand OR settlement' },
  { id:7, label:'Scam / CBI / Litigation',
    keywords:'fraud OR default OR kickback OR scandal OR probe OR penalty OR misconduct OR CBI OR imprisonment OR police OR scam OR vigilance OR litigation OR arrests OR accused OR alleged OR sentenced OR illegal OR lawsuit' },
  { id:8, label:'Financial Crime / Detention',
    keywords:'derogatory OR detain OR detention OR discipline OR discriminate OR disgrace OR disqualify OR embezzle OR evade OR extort OR felon OR fine OR fraud OR fugitive OR graft OR harass OR illegal OR illicit OR implicate OR imprison OR incarcerate' },
  { id:9, label:'Orders / Sanctions / Revocation',
    keywords:'overrule OR override OR vacate OR recall OR abolish OR retract OR withdraw OR invalidate OR reverse OR abrogate OR annul OR void OR quash OR cancel OR revoke OR negate OR nullify OR warn OR terminate OR repeal OR rescind' },
];

// ── STEP 1: GOOGLE SEARCH VIA SERPAPI ──
async function googleSearch(query) {
  try {
    const response = await axios.get('https://serpapi.com/search', {
      params: {
        q: query,
        api_key: SERP_API_KEY,
        engine: 'google',
        num: 10,
        hl: 'en',
        gl: 'in',   // India results
      }
    });
    const results = response.data.organic_results || [];
    return results.map(r => ({
      title:   r.title,
      link:    r.link,
      snippet: r.snippet || '',
      source:  r.source || new URL(r.link).hostname,
    }));
  } catch (e) {
    console.error('SerpAPI error:', e.message);
    return [];
  }
}

// ── STEP 2: GEMINI SCORES & SUMMARISES RESULTS ──
async function analyseWithGemini(name, org, stringDef, searchResults) {
  if (!searchResults.length) {
    return { findings: [], has_adverse: false, summary: 'No results found for this search string.' };
  }

  const resultsText = searchResults.map((r, i) =>
    `[${i+1}] Title: ${r.title}\nSource: ${r.source}\nURL: ${r.link}\nSnippet: ${r.snippet}`
  ).join('\n\n');

  const prompt = `You are a senior due diligence analyst specialising in Indian adverse media research.

Subject: ${name}${org ? '\nOrganisation: ' + org : ''}

The following are REAL Google search results for the query:
"${name}" AND (${stringDef.keywords})

Search category: ${stringDef.label}

--- REAL SEARCH RESULTS ---
${resultsText}
---

Analyse each result. For each result that is genuinely adverse/relevant to the subject "${name}", create a finding.
IMPORTANT: Only include results that are actually about THIS person named "${name}". Ignore unrelated results.

Return ONLY valid JSON (no markdown):
{
  "findings": [
    {
      "headline": "exact article title from search results",
      "source": "publication name",
      "date": "date if available or Unknown",
      "summary": "1-2 sentence summary of what the adverse finding is",
      "severity": "HIGH or MEDIUM or LOW",
      "matched_keywords": ["keyword1", "keyword2"],
      "link": "exact URL from search results",
      "nv_matched": "${name}"
    }
  ],
  "has_adverse": true or false,
  "summary": "one sentence summary of findings for this string"
}`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;
    const response = await axios.post(url, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 2000 }
    });
    let text = response.data.candidates[0].content.parts[0].text.trim();
    text = text.replace(/^```json|^```|```$/gm, '').trim();
    return JSON.parse(text);
  } catch (e) {
    console.error('Gemini error:', e.message);
    return { findings: [], has_adverse: false, summary: 'Analysis failed: ' + e.message };
  }
}

// ── MAIN ROUTE: RUN ADVERSE SEARCH ──
app.post('/api/adverse-search', async (req, res) => {
  const { name, org, country, variations } = req.body;
  if (!name) return res.status(400).json({ error: 'Subject name required' });

  // Use top 5 NVs to keep API usage manageable
  const topNVs = (variations || [{ name }]).slice(0, 5);
  const results = {};

  for (const s of ADVERSE_STRINGS) {
    results[s.id] = { label: s.label, findings: [], has_adverse: false, summary: '', queries_run: [] };

    for (const nv of topNVs) {
      const query = `"${nv.name}" AND (${s.keywords})`;
      results[s.id].queries_run.push(query);

      // Step 1: Real Google search
      const searchResults = await googleSearch(query);

      // Step 2: Gemini analyses real results
      if (searchResults.length > 0) {
        const analysis = await analyseWithGemini(name, org, s, searchResults);
        if (analysis.findings && analysis.findings.length) {
          // Tag which NV matched
          analysis.findings.forEach(f => f.nv_matched = nv.name);
          results[s.id].findings.push(...analysis.findings);
          results[s.id].has_adverse = true;
        }
        if (!results[s.id].summary && analysis.summary) {
          results[s.id].summary = analysis.summary;
        }
      }
    }

    // Deduplicate findings by link
    const seen = new Set();
    results[s.id].findings = results[s.id].findings.filter(f => {
      if (seen.has(f.link)) return false;
      seen.add(f.link);
      return true;
    });
  }

  res.json({ name, org, country, results });
});

// ── HEALTH CHECK ──
app.get('/api/health', (req, res) => res.json({ status: 'ok', message: 'ClearView API running' }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`ClearView backend running on port ${PORT}`));
