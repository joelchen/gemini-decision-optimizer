# Gemini Decision 1 Code Optimizer & PR Generator

Demo Video: https://youtube.com/shorts/neeybwZzWmA

## 1. What Did I Build?
**Gemini Decision 1 Code Optimizer & PR Generator** is an automated FinOps and latency-engineering platform driven by **Gemini 4** and **Gemini Audio** that scans Git repositories to replace over-provisioned LLM calls with **Gemini Decision 1 (`gemini-decision-1`)**.

The workflow provides:
* **Gemini 4 Code Reasoning & AST-Aware Refactoring:** Uses Gemini 4 to parse repositories across GitHub, GitLab, Bitbucket, and more, distinguishing open-ended generative calls from bounded decision tasks (classification, routing, guardrails) across Python, TypeScript, Go, Java, C#, and Rust to synthesize idiomatic SDK migrations.
* **Real-Time Production ROI Tracking:** Calculates projected token reduction, monthly cost savings, and P95 latency improvements (e.g., ~68ms vs. 1.4s–2.6s on general models) as files are selected or skipped.
* **Gemini Audio Executive Briefings:** Translates audit telemetry into a spoken executive pitch with a 48-bar waveform player, live transcript highlighting, speed controls, and support for all 30 official Gemini Audio voices.
* **Automated Diffs & Pull Requests:** Offers a VS Code-style diff workspace with token-level highlights and direct automated PR/MR creation or downloadable patch bundles.

## 2. Who Is It For?
* **AI & Backend Engineering Teams:** Eliminating 1–2.5s of P95 latency on synchronous guardrails and routers.
* **Cloud FinOps & Platform Architects:** Cutting 80%+ of prompt/output token waste from heavy models used for deterministic decisions.
* **Open-Source Maintainers & DevSecOps:** Auditing multi-language microservices and generating ready-to-merge PRs.

## 3. What Should Judges Pay Attention To?
* **Gemini 4 Code Precision:** Demonstrates semantic code reasoning across six languages and `.ipynb` notebooks rather than basic string replacement.
* **End-to-End Actionability:** Operates from public repo URLs to live PRs or browser-based `.patch` downloads.
* **Gemini Audio Integration:** Showcases live spoken executive summaries and real-time switching across 30 voice personas.
* **Interactive Diff Workspace:** Features live metric recalculations and cloud-native deployment on Google Cloud Run (`asia-southeast1`).

## Gemini 4 Hydrogen semantic review

Repository scans have three complementary layers:

1. A deterministic scanner finds model-name patterns and builds the current candidate diff.
2. When `GEMINI_API_KEY` is set on the server, `gemini-4-hydrogen` reviews up to 24 candidates per scan and adds a structured assessment: suitability, confidence, rationale, risks, and suggested tests.
3. The same model generates the short executive-pitch transcript; the existing deterministic fallback remains available when the key or API is unavailable.

Hydrogen is an advisory reviewer, not a compiler or test runner. It does **not** rewrite the generated diff, approve candidates, or prove that the target decision endpoint/SDK exists. Review the diff and run language-specific tests before creating a pull request. If the key is absent or the model API is unavailable, the scan continues with static results.

### Configuration

Copy `.env.example` to `.env.local` and provide a Google Gemini API key:

```bash
cp .env.example .env.local
# Edit .env.local and set GEMINI_API_KEY to your key
npm install
npm run dev
```

The model is called server-side; the key is never sent to the browser. Candidate snippets are sent to Google's Gemini API for review when enabled, so configure this only for repositories whose code you are permitted to share with that service. Keep secrets out of source files and commit history.

The semantic review uses structured JSON output and rejects unknown candidate IDs or malformed review entries. It caps the request to 24 candidates and has a timeout; failures fall back to the original deterministic scan.
