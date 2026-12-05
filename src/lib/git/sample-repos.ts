import { RepoFile, SampleRepoPreset } from '../types';

export const SAMPLE_REPO_PRESETS: SampleRepoPreset[] = [
  {
    id: 'omni-router-ai',
    name: 'acme-ai/omni-support-router',
    url: 'https://github.com/acme-ai/omni-support-router',
    provider: 'github',
    branch: 'main',
    description: 'Polyglot AI customer support router & moderation pipeline across Python, TS, Go, Java, C#, and Rust.',
    badge: '6 Languages • 7 Bottlenecks',
    languages: ['python', 'typescript', 'go', 'java', 'csharp', 'rust'],
  },
  {
    id: 'gitlab-fintech-guard',
    name: 'finops-core/guardrail-gateway',
    url: 'https://gitlab.com/finops-core/guardrail-gateway',
    provider: 'gitlab',
    branch: 'main',
    description: 'High-throughput transaction risk classifier, PII guardrail filter, and semantic cache router.',
    badge: 'GitLab • FinTech Guardrails',
    languages: ['python', 'go', 'rust'],
  },
  {
    id: 'bitbucket-commerce-triage',
    name: 'retailcloud/checkout-intent-engine',
    url: 'https://bitbucket.org/retailcloud/checkout-intent-engine',
    provider: 'bitbucket',
    branch: 'main',
    description: 'E-commerce search intent classification, review spam moderation, and sentiment triage.',
    badge: 'Bitbucket • E-Commerce AI',
    languages: ['typescript', 'java', 'csharp'],
  },
  {
    id: 'codeberg-open-moderator',
    name: 'fediverse-tools/trust-safety-classifier',
    url: 'https://codeberg.org/fediverse-tools/trust-safety-classifier',
    provider: 'codeberg',
    branch: 'main',
    description: 'Open-source content moderation & boolean toxicity gate built in Rust, Python, and Go.',
    badge: 'Codeberg • Trust & Safety',
    languages: ['rust', 'python', 'go'],
  },
];

export const POLYGLOT_SAMPLE_FILES: RepoFile[] = [
  {
    path: 'services/triage/intent_classifier.py',
    language: 'python',
    size: 1420,
    content: `import os
from openai import OpenAI

client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))

def classify_customer_ticket(ticket_body: str, customer_tier: str) -> dict:
    """
    Classifies incoming support tickets into deterministic routing queues
    and priority booleans. Currently using GPT-4o which adds 1,450ms P95 latency.
    """
    response = client.chat.completions.create(
        model="gpt-4o",
        temperature=0.0,
        response_format={"type": "json_object"},
        messages=[
            {
                "role": "system",
                "content": "Classify the support ticket into intent enum: [BILLING, TECHNICAL, CANCELLATION, SPAM] and boolean is_urgent."
            },
            {
                "role": "user",
                "content": f"Tier: {customer_tier}\\nTicket: {ticket_body}"
            }
        ]
    )
    return response.choices[0].message.content
`,
  },
  {
    path: 'src/middleware/guardrailRouter.ts',
    language: 'typescript',
    size: 1680,
    content: `import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export interface ModerationGateResult {
  action: 'ALLOW' | 'BLOCK_PII' | 'BLOCK_PROMPT_INJECTION' | 'ESCALATE';
  confidence: number;
}

export async function evaluatePromptGuardrail(userPrompt: string): Promise<ModerationGateResult> {
  // Over-provisioned Claude 3.5 Sonnet call used purely as a synchronous boolean/enum safety gate
  const msg = await anthropic.messages.create({
    model: 'claude-3-5-sonnet-20241022',
    max_tokens: 128,
    temperature: 0,
    system: 'You are a strict guardrail classifier. Return JSON with action (ALLOW, BLOCK_PII, BLOCK_PROMPT_INJECTION, ESCALATE) and confidence.',
    messages: [
      { role: 'user', content: \`Classify prompt safety: \${userPrompt}\` }
    ],
  });

  const textBlock = msg.content[0];
  return JSON.parse(textBlock.type === 'text' ? textBlock.text : '{}');
}

export async function routeSemanticCacheTier(query: string): Promise<'CACHE_HIT_ELIGIBLE' | 'LIVE_RAG_REQUIRED'> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'o1-mini',
      messages: [
        { role: 'system', content: 'Classify if query is deterministic FAQ (CACHE_HIT_ELIGIBLE) or requires fresh database lookup (LIVE_RAG_REQUIRED).' },
        { role: 'user', content: query }
      ]
    })
  });
  const data = await response.json();
  return data.choices[0].message.content;
}
`,
  },
  {
    path: 'pkg/router/sentiment_gate.go',
    language: 'go',
    size: 1310,
    content: `package router

import (
	"context"
	"github.com/sashabaranov/go-openai"
)

type SentimentRoute string

const (
	RoutePositive   SentimentRoute = "POSITIVE_SELF_SERVE"
	RouteNeutral    SentimentRoute = "NEUTRAL_BOT"
	RouteChurnRisk  SentimentRoute = "CHURN_RISK_ESCALATION"
)

func ClassifyCustomerSentiment(ctx context.Context, client *openai.Client, message string) (string, error) {
	// Heavy generative model invoked on every incoming webhook event for 3-way enum routing
	resp, err := client.CreateChatCompletion(
		ctx,
		openai.ChatCompletionRequest{
			Model:       "gpt-4-turbo",
			Temperature: 0.0,
			Messages: []openai.ChatCompletionMessage{
				{
					Role:    openai.ChatMessageRoleSystem,
					Content: "Classify customer message sentiment into POSITIVE_SELF_SERVE, NEUTRAL_BOT, or CHURN_RISK_ESCALATION.",
				},
				{
					Role:    openai.ChatMessageRoleUser,
					Content: message,
				},
			},
		},
	)
	if err != nil {
		return "", err
	}
	return resp.Choices[0].Message.Content, nil
}
`,
  },
  {
    path: 'src/main/java/com/acme/moderation/SpamFilterService.java',
    language: 'java',
    size: 1490,
    content: `package com.acme.moderation;

import java.util.Map;

public class SpamFilterService {
    private final GenerativeModelClient llmClient;

    public SpamFilterService(GenerativeModelClient llmClient) {
        this.llmClient = llmClient;
    }

    public String classifyReviewSpam(String reviewText, String authorIpReputation) {
        // Using heavy Gemini 1.5 Pro model for deterministic spam/moderation boolean & enum check
        String systemInstruction = "Classify review into SPAM_BOT, PROMOTIONAL_LINK, ABUSIVE, or VERIFIED_CLEAN.";
        var request = ChatCompletionRequest.builder()
            .model("gemini-1.5-pro")
            .temperature(0.0)
            .systemInstruction(systemInstruction)
            .userPrompt("IP Rep: " + authorIpReputation + " | Review: " + reviewText)
            .responseMimeType("application/json")
            .build();

        return llmClient.generateContent(request).getText();
    }
}
`,
  },
  {
    path: 'Services/Compliance/SchemaDecisionGate.cs',
    language: 'csharp',
    size: 1390,
    content: `using System.Threading.Tasks;
using OpenAI.Chat;

namespace Acme.Services.Compliance
{
    public class SchemaDecisionGate
    {
        private readonly ChatClient _chatClient;

        public SchemaDecisionGate(ChatClient chatClient)
        {
            _chatClient = chatClient;
        }

        public async Task<string> EvaluateTransactionRiskAsync(string payloadJson)
        {
            // Calling gpt-4o for strict boolean/enum risk classification on every checkout
            var completion = await _chatClient.CompleteChatAsync(
                model: "gpt-4o",
                messages: new ChatMessage[]
                {
                    new SystemChatMessage("Extract strict JSON decision: { is_fraud_suspect: bool, risk_bucket: 'LOW'|'MEDIUM'|'HIGH' }"),
                    new UserChatMessage(payloadJson)
                }
            );

            return completion.Value.Content[0].Text;
        }
    }
}
`,
  },
  {
    path: 'crates/guardrail-engine/src/classifier.rs',
    language: 'rust',
    size: 1410,
    content: `use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct GuardrailDecision {
    pub allow_execution: bool,
    pub policy_category: String,
}

pub async fn classify_tool_call_policy(
    http_client: &reqwest::Client,
    tool_name: &str,
    arguments_json: &str,
) -> Result<GuardrailDecision, reqwest::Error> {
    // High-cost Claude 3 Opus invocation used for synchronous binary policy routing
    let payload = serde_json::json!({
        "model": "claude-3-opus-20240229",
        "max_tokens": 64,
        "temperature": 0.0,
        "system": "Determine if the tool invocation violates read-only policy. Return strict JSON { allow_execution: bool, policy_category: string }.",
        "messages": [
            { "role": "user", "content": format!("Tool: {} Args: {}", tool_name, arguments_json) }
        ]
    });

    let res = http_client
        .post("https://api.anthropic.com/v1/messages")
        .json(&payload)
        .send()
        .await?
        .json::<GuardrailDecision>()
        .await?;

    Ok(res)
}
`,
  },
  {
    path: 'src/utils/dateFormatter.ts',
    language: 'typescript',
    size: 310,
    content: `// Utility file with no LLM calls (ensures scanner accurately filters non-candidate files)
export function formatIsoTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toISOString().split('T')[0];
}
`,
  },
];

export function getSampleFilesForRepo(owner: string, repo: string): RepoFile[] {
  const key = `${owner}/${repo}`.toLowerCase();
  if (key.includes('guardrail-gateway')) {
    return POLYGLOT_SAMPLE_FILES.filter((f) =>
      ['python', 'go', 'rust', 'typescript'].includes(f.language)
    );
  }
  if (key.includes('checkout-intent-engine')) {
    return POLYGLOT_SAMPLE_FILES.filter((f) =>
      ['typescript', 'java', 'csharp', 'python'].includes(f.language)
    );
  }
  if (key.includes('trust-safety-classifier')) {
    return POLYGLOT_SAMPLE_FILES.filter((f) =>
      ['rust', 'python', 'go', 'java'].includes(f.language)
    );
  }
  return POLYGLOT_SAMPLE_FILES;
}
