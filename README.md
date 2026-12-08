# Gemini Decision 1 Code Optimizer & PR Generator

Demo Video: https://youtube.com/shorts/neeybwZzWmA

Live App (Cloud Run Singapore): https://gemini-decision-optimizer-879771324140.asia-southeast1.run.app

## 1. What Did I Build?
Gemini Decision 1 Code Optimizer & PR Generator is an automated FinOps and latency-engineering web platform that scans Git repositories to detect over-provisioned frontier LLM calls (such as GPT-4o, OpenAI o1, Claude 3.5 Sonnet/Opus, Gemini Pro, and Llama/Groq models) used for synchronous classification, routing, and guardrail tasks—and automatically refactors them to Gemini Decision 1 (gemini-decision-1).

In a single workflow, the app:
Ingests & Scans Multi-Host Git Repositories: Connects to GitHub, GitLab, Bitbucket, Gitea, Forgejo, and Codeberg across Python (.py & .ipynb Jupyter Notebooks), TypeScript/JavaScript, Go, Java, C#, and Rust to identify bounded classification bottlenecks (intent classification, guardrail & policy gates, sentiment/churn routing, semantic cache routing, spam moderation, and strict schema extraction).
Quantifies Production ROI in Real Time: Computes projected token reduction (%), monthly cost savings ($), and P95 latency savings (ms) (~68ms P95 with Gemini Decision 1 vs. 1,400ms–2,650ms on general-purpose reasoning models), dynamically recalculating as engineers accept or skip individual files.
Synthesizes a Spoken Executive Pitch with Gemini Audio: Generates a tailored spoken executive ROI briefing with an interactive 48-bar waveform player, sentence-synchronized live transcript highlighting, playback speed controls (1x, 1.25x, 1.5x), and support for all 30 official Gemini Audio voices (Kore, Puck, Charon, Zephyr, Fenrir, Aoede, etc.).
Generates Idiomatic Code Diffs & Automated Pull Requests: Provides a VS Code-style Split & Unified Diff Workspace with token-level syntax highlighting and one-click Pull Request / Merge Request automation—either automatically forking, committing, and opening a live PR on the target repository with a Personal Access Token, or generating an in-app PR preview and downloadable gemini-decision-1.patch bundle.

## 2. Who Is It For?
AI & Backend Engineering Teams: Developers running high-throughput LLM pipelines where synchronous guardrails, intent routers, or moderation gates sit on the critical request path and add 1–2.5 seconds of avoidable P95 latency.
Cloud FinOps & Platform Architects: Engineering leaders looking to eliminate 80%+ of prompt/output token waste caused by invoking heavy generative/reasoning models for tasks that only require a deterministic enum, boolean, or structured schema decision.
Open-Source Maintainers & DevSecOps Teams: Teams maintaining polyglot microservices or AI agent guardrails who want an instant audit of their repository's LLM calls and a ready-to-merge Pull Request without manual refactoring.

## 3. What Should Judges Pay Attention To?
End-to-End Actionability (From Repo URL → Live Pull Request in Seconds): Unlike static code analyzers that only output recommendations, this tool generates language-idiomatic SDK migrations across 6 programming languages + Jupyter Notebooks (.ipynb) and ships them directly. Test it with any public AI repo (e.g., https://github.com/Md-Emon-Hasan/Guardrails-for-AI-and-LLM-Agents or the built-in polyglot presets):
Without a token: Preview the complete Pull Request, ROI Markdown table, CLI commands, and download a standard gemini-decision-1.patch file directly in the browser.
With a Personal Access Token: The backend automatically detects repository permissions, forks third-party repositories when needed, creates the Git tree/commit/branch via REST API, and opens a live Pull Request.
Gemini Audio Executive Pitch with All 30 Voices: Click Play Pitch in the Gemini Audio player to hear the tailored executive ROI summary spoken from start to finish with live sentence highlighting, and switch between all 30 Gemini Audio voice personas (Kore — Firm, Puck — Upbeat, Zephyr — Bright, Charon — Informative, etc.) in real time.
Interactive VS Code-Style Diff Engine & Live ROI Telemetry: Toggle between Split View and Unified Inline View in the Diff Workspace to inspect token-level highlights, and click "Included in PR / Excluded" on any file to watch the Token Reduction %, Monthly Cost Savings, and P95 Latency metrics recalculate instantaneously.
Cloud-Native Production Deployment: Packaged as a standalone Next.js container and deployed serverlessly on Google Cloud Run in Singapore (asia-southeast1) for low-latency regional execution.
