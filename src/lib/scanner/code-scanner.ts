import {
  DetectedCandidate,
  OptimizationCategory,
  RepoFile,
  ScannedFileResult,
  SupportedLanguage,
} from '../types';
import { computeAlignedDiff } from './diff-engine';

interface ModelCatalogEntry {
  pattern: RegExp;
  displayName: string;
  vendor: 'OpenAI' | 'Anthropic' | 'Google' | 'Meta / Groq';
  p95LatencyMs: number;
  costPer1kCalls: number;
  inputTokensAvg: number;
  outputTokensAvg: number;
}

const HEAVY_MODEL_CATALOG: ModelCatalogEntry[] = [
  {
    pattern: /gpt-4o(?!-mini)/i,
    displayName: 'OpenAI GPT-4o',
    vendor: 'OpenAI',
    p95LatencyMs: 1420,
    costPer1kCalls: 4.25,
    inputTokensAvg: 520,
    outputTokensAvg: 85,
  },
  {
    pattern: /gpt-4-turbo|gpt-4(?!o)/i,
    displayName: 'OpenAI GPT-4 Turbo',
    vendor: 'OpenAI',
    p95LatencyMs: 1890,
    costPer1kCalls: 8.4,
    inputTokensAvg: 560,
    outputTokensAvg: 95,
  },
  {
    pattern: /\bo1(-mini|-preview)?\b|\bo3-mini\b/i,
    displayName: 'OpenAI o1 Reasoning',
    vendor: 'OpenAI',
    p95LatencyMs: 2650,
    costPer1kCalls: 9.8,
    inputTokensAvg: 610,
    outputTokensAvg: 180,
  },
  {
    pattern: /claude-3[-.]5-sonnet[\w-]*/i,
    displayName: 'Claude 3.5 Sonnet',
    vendor: 'Anthropic',
    p95LatencyMs: 1540,
    costPer1kCalls: 4.8,
    inputTokensAvg: 540,
    outputTokensAvg: 90,
  },
  {
    pattern: /claude-3-opus[\w-]*/i,
    displayName: 'Claude 3 Opus',
    vendor: 'Anthropic',
    p95LatencyMs: 2480,
    costPer1kCalls: 14.2,
    inputTokensAvg: 590,
    outputTokensAvg: 110,
  },
  {
    pattern: /gemini-(1\.5|2\.5)-pro[\w-]*/i,
    displayName: 'Gemini 1.5/2.5 Pro',
    vendor: 'Google',
    p95LatencyMs: 1380,
    costPer1kCalls: 3.6,
    inputTokensAvg: 500,
    outputTokensAvg: 80,
  },
  {
    pattern: /meta-llama\/llama-[\w.-]+|llama-3[\w.-]+/i,
    displayName: 'Llama 3 / Guard (Groq)',
    vendor: 'Meta / Groq',
    p95LatencyMs: 640,
    costPer1kCalls: 0.79,
    inputTokensAvg: 480,
    outputTokensAvg: 70,
  },
  {
    pattern: /mixtral-8x[\w.-]+|deepseek-r1[\w.-]*/i,
    displayName: 'Mixtral / DeepSeek Reasoning',
    vendor: 'Meta / Groq',
    p95LatencyMs: 1150,
    costPer1kCalls: 1.45,
    inputTokensAvg: 510,
    outputTokensAvg: 95,
  },
];

const DECISION_1_LATENCY_MS = 68;
const DECISION_1_COST_PER_1K = 0.08;

function classifyTaskCategory(contextText: string): {
  category: OptimizationCategory;
  categoryLabel: string;
  reason: string;
} {
  const lower = contextText.toLowerCase();

  if (lower.includes('guardrail') || lower.includes('injection') || lower.includes('policy')) {
    return {
      category: 'guardrail_filtering',
      categoryLabel: 'Guardrail & Policy Gate',
      reason:
        'Synchronous safety/policy gate executes on critical request path; Gemini Decision 1 provides deterministic sub-70ms policy enforcement.',
    };
  }
  if (lower.includes('cache') || lower.includes('rag') || lower.includes('route')) {
    if (lower.includes('sentiment') || lower.includes('churn')) {
      return {
        category: 'sentiment_routing',
        categoryLabel: 'Sentiment & Churn Routing',
        reason:
          'Multi-bucket sentiment triage does not require open-ended generation; Gemini Decision 1 routes customer sentiment in 68ms P95.',
      };
    }
    if (lower.includes('cache')) {
      return {
        category: 'semantic_routing',
        categoryLabel: 'Semantic Cache Router',
        reason:
          'Using a reasoning LLM as a cache-tier gate adds >2s latency overhead; Gemini Decision 1 evaluates semantic routing instantly.',
      };
    }
  }
  if (lower.includes('sentiment') || lower.includes('churn')) {
    return {
      category: 'sentiment_routing',
      categoryLabel: 'Sentiment & Churn Routing',
      reason:
        'Multi-bucket sentiment triage does not require open-ended generation; Gemini Decision 1 routes customer sentiment in 68ms P95.',
    };
  }
  if (lower.includes('intent') || lower.includes('ticket')) {
    return {
      category: 'intent_classification',
      categoryLabel: 'Intent Classification',
      reason:
        'Deterministic support ticket queue classification and priority tagging is over-provisioned on frontier generative models.',
    };
  }
  if (lower.includes('spam') || lower.includes('moderation') || lower.includes('abusive')) {
    return {
      category: 'spam_moderation',
      categoryLabel: 'Spam & Content Moderation',
      reason:
        'High-volume review/comment moderation uses bounded enum labels ideal for Gemini Decision 1 classifier endpoints.',
    };
  }
  if (lower.includes('fraud') || lower.includes('risk_bucket') || lower.includes('schema')) {
    return {
      category: 'strict_json_schema',
      categoryLabel: 'Strict Schema Decisioning',
      reason:
        'Bounded JSON boolean + risk-tier extraction can be executed natively by Gemini Decision 1 with zero schema drift.',
    };
  }

  return {
    category: 'boolean_enum_extraction',
    categoryLabel: 'Boolean & Enum Extraction',
    reason:
      'Bounded classification task detected; replacing generative completion with Gemini Decision 1 cuts latency by >94%.',
  };
}

/**
 * Generates language-idiomatic Gemini Decision 1 refactored code for a file.
 */
function transformCodeForLanguage(
  language: SupportedLanguage,
  originalContent: string,
  matchedModels: { lineIndex: number; modelStr: string; catalog: ModelCatalogEntry }[]
): string {
  let updated = originalContent;

  switch (language) {
    case 'python': {
      // Replace OpenAI / Anthropic / Groq client imports with google.genai Decision 1 client
      updated = updated.replace(
        /from openai import OpenAI/g,
        'from google import genai\nfrom google.genai import types'
      );
      updated = updated.replace(
        /from langchain_groq import ChatGroq/g,
        'from langchain_google_genai import ChatGoogleGenerativeAI'
      );
      updated = updated.replace(
        /ChatGroq\(/g,
        'ChatGoogleGenerativeAI('
      );
      updated = updated.replace(
        /client\s*=\s*OpenAI\([^\n]*\)/g,
        'client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))'
      );
      updated = updated.replace(
        /Currently using GPT-4o which adds 1,450ms P95 latency\./g,
        'Optimized with Gemini Decision 1 (~68ms P95 structured decisioning).'
      );
      updated = updated.replace(
        /client\.chat\.completions\.create\(/g,
        'client.decisions.classify('
      );
      for (const m of matchedModels) {
        updated = updated.replace(
          new RegExp(`model\\s*=\\s*["']${escapeRegExp(m.modelStr)}["']`, 'g'),
          'model="gemini-decision-1", decision_mode="STRUCTURED_ENUM"'
        );
      }
      updated = updated.replace(
        /return response\.choices\[0\]\.message\.content/g,
        'return response.decision_payload'
      );
      break;
    }

    case 'typescript':
    case 'javascript': {
      updated = updated.replace(
        /import Anthropic from ['"]@anthropic-ai\/sdk['"];?/g,
        "import { GeminiDecisionClient } from '@google/genai-decision';"
      );
      updated = updated.replace(
        /const anthropic = new Anthropic\(\{\s*apiKey:\s*process\.env\.ANTHROPIC_API_KEY,?\s*\}\);/g,
        'const decisionClient = new GeminiDecisionClient({ apiKey: process.env.GEMINI_API_KEY });'
      );
      updated = updated.replace(
        /\/\/ Over-provisioned Claude 3\.5 Sonnet call[^\n]*/g,
        '// Ultra-low-latency Gemini Decision 1 synchronous safety & enum guardrail'
      );
      updated = updated.replace(
        /anthropic\.messages\.create\(/g,
        'decisionClient.decide('
      );
      updated = updated.replace(
        /https:\/\/api\.openai\.com\/v1\/chat\/completions/g,
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-decision-1:decide'
      );
      for (const m of matchedModels) {
        updated = updated.replace(
          new RegExp(`model:\\s*['"]${escapeRegExp(m.modelStr)}['"]`, 'g'),
          "model: 'gemini-decision-1'"
        );
      }
      break;
    }

    case 'go': {
      updated = updated.replace(
        /"github\.com\/sashabaranov\/go-openai"/g,
        '"google.golang.org/genai/decision"'
      );
      updated = updated.replace(
        /client \*openai\.Client/g,
        'client *decision.Client'
      );
      updated = updated.replace(
        /\/\/ Heavy generative model invoked[^\n]*/g,
        '// Sub-70ms Gemini Decision 1 deterministic 3-way sentiment router'
      );
      updated = updated.replace(
        /client\.CreateChatCompletion\(/g,
        'client.EvaluateDecision('
      );
      updated = updated.replace(
        /openai\.ChatCompletionRequest/g,
        'decision.DecisionRequest'
      );
      for (const m of matchedModels) {
        updated = updated.replace(
          new RegExp(`Model:\\s*["']${escapeRegExp(m.modelStr)}["']`, 'g'),
          'Model:       "gemini-decision-1",\n\t\t\tDecisionSchema: "SENTIMENT_ENUM_V1"'
        );
      }
      break;
    }

    case 'java': {
      updated = updated.replace(
        /\/\/ Using heavy Gemini 1\.5 Pro model[^\n]*/g,
        '// Upgraded to Gemini Decision 1 for deterministic low-latency spam classification'
      );
      updated = updated.replace(
        /ChatCompletionRequest\.builder\(\)/g,
        'GeminiDecisionRequest.builder()'
      );
      for (const m of matchedModels) {
        updated = updated.replace(
          new RegExp(`\\.model\\(["']${escapeRegExp(m.modelStr)}["']\\)`, 'g'),
          '.model("gemini-decision-1")\n            .decisionBudgetTokens(16)'
        );
      }
      updated = updated.replace(
        /llmClient\.generateContent\(request\)\.getText\(\)/g,
        'llmClient.evaluateDecision(request).getDecisionJson()'
      );
      break;
    }

    case 'csharp': {
      updated = updated.replace(
        /using OpenAI\.Chat;/g,
        'using Google.GenAI.Decision;'
      );
      updated = updated.replace(
        /\/\/ Calling gpt-4o for strict boolean\/enum[^\n]*/g,
        '// Gemini Decision 1 native schema classifier (~68ms P95)'
      );
      updated = updated.replace(
        /_chatClient\.CompleteChatAsync\(/g,
        '_chatClient.EvaluateDecisionAsync('
      );
      for (const m of matchedModels) {
        updated = updated.replace(
          new RegExp(`model:\\s*["']${escapeRegExp(m.modelStr)}["']`, 'g'),
          'model: "gemini-decision-1"'
        );
      }
      break;
    }

    case 'rust': {
      updated = updated.replace(
        /\/\/ High-cost Claude 3 Opus invocation[^\n]*/g,
        '// High-speed Gemini Decision 1 binary policy gate'
      );
      updated = updated.replace(
        /https:\/\/api\.anthropic\.com\/v1\/messages/g,
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-decision-1:decide'
      );
      for (const m of matchedModels) {
        updated = updated.replace(
          new RegExp(`"model":\\s*["']${escapeRegExp(m.modelStr)}["']`, 'g'),
          '"model": "gemini-decision-1",\n        "decision_mode": "STRICT_SCHEMA"'
        );
      }
      break;
    }
  }

  // Generic fallback replacement if a custom snippet used another syntax for the model string
  for (const m of matchedModels) {
    updated = updated.replace(
      new RegExp(`(\\\\?["'])${escapeRegExp(m.modelStr)}\\1`, 'g'),
      '$1gemini-decision-1$1'
    );
  }

  return updated;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Scans a single repository file for over-provisioned generative LLM calls
 * that can be replaced with Gemini Decision 1.
 */
export function scanSingleFile(file: RepoFile): ScannedFileResult {
  const lines = file.content.replace(/\r\n/g, '\n').split('\n');
  const candidates: DetectedCandidate[] = [];
  const matchedModels: {
    lineIndex: number;
    modelStr: string;
    catalog: ModelCatalogEntry;
  }[] = [];

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    const unquoted = trimmed
      .replace(/^["']|["'],?$/g, '')
      .replace(/\\"/g, '"')
      .trim();
    // Skip comment lines, markdown lines, and docstrings so only actual code model invocations are counted
    if (
      trimmed.startsWith('//') ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('*') ||
      trimmed.startsWith('/*') ||
      unquoted.startsWith('//') ||
      unquoted.startsWith('#') ||
      unquoted.startsWith('*') ||
      unquoted.startsWith('/*') ||
      unquoted.startsWith('|') ||
      unquoted.startsWith('- ') ||
      trimmed.includes('Currently using')
    ) {
      return;
    }

    for (const catalog of HEAVY_MODEL_CATALOG) {
      const match = line.match(catalog.pattern);
      if (match) {
        const modelStr = match[0];
        matchedModels.push({ lineIndex: idx, modelStr, catalog });

        const startIdx = Math.max(0, idx - 3);
        const endIdx = Math.min(lines.length - 1, idx + 7);
        const contextLines = lines.slice(startIdx, endIdx + 1);
        const contextSnippet = contextLines.join('\n');

        const { category, categoryLabel, reason } = classifyTaskCategory(
          file.content + '\n' + contextSnippet
        );

        const replacementSnippet = contextSnippet.replace(
          new RegExp(escapeRegExp(modelStr), 'g'),
          'gemini-decision-1'
        );

        candidates.push({
          id: `${file.path}:L${idx + 1}`,
          lineStart: startIdx + 1,
          lineEnd: endIdx + 1,
          originalModel: catalog.displayName,
          originalVendor: catalog.vendor,
          category,
          categoryLabel,
          reason,
          originalSnippet: contextSnippet,
          replacementSnippet,
          estimatedInputTokens: catalog.inputTokensAvg,
          estimatedOutputTokens: catalog.outputTokensAvg,
          originalLatencyMs: catalog.p95LatencyMs,
          decision1LatencyMs: DECISION_1_LATENCY_MS,
          originalCostPer1kCalls: catalog.costPer1kCalls,
          decision1CostPer1kCalls: DECISION_1_COST_PER_1K,
        });
        break;
      }
    }
  });

  const optimizedContent =
    candidates.length > 0
      ? transformCodeForLanguage(file.language, file.content, matchedModels)
      : file.content;

  const diffRows = computeAlignedDiff(file.content, optimizedContent);

  return {
    path: file.path,
    language: file.language,
    originalContent: file.content,
    optimizedContent,
    candidates,
    diffRows,
    accepted: candidates.length > 0,
  };
}

/**
 * Scans an entire array of repository files and returns only files containing
 * optimization candidates (plus overall file counts).
 */
export function scanRepositoryFiles(files: RepoFile[]): {
  totalFilesScanned: number;
  candidateFiles: ScannedFileResult[];
} {
  const allResults = files.map((file) => scanSingleFile(file));
  const candidateFiles = allResults.filter((res) => res.candidates.length > 0);

  return {
    totalFilesScanned: files.length,
    candidateFiles,
  };
}
