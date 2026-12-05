import { describe, expect, it } from 'vitest';
import { scanRepositoryFiles, scanSingleFile } from '../scanner/code-scanner';
import { POLYGLOT_SAMPLE_FILES } from '../git/sample-repos';

describe('Multi-Language Static & Semantic Code Scanner', () => {
  it('detects heavy LLM calls and transforms code across all 6 languages (Python, TS/JS, Go, Java, C#, Rust)', () => {
    const { totalFilesScanned, candidateFiles } = scanRepositoryFiles(POLYGLOT_SAMPLE_FILES);

    // 7 total files in POLYGLOT_SAMPLE_FILES: 6 with LLM calls + 1 pure utility file
    expect(totalFilesScanned).toBe(7);
    expect(candidateFiles.length).toBe(6);

    const languagesCovered = new Set(candidateFiles.map((f) => f.language));
    expect(languagesCovered.has('python')).toBe(true);
    expect(languagesCovered.has('typescript')).toBe(true);
    expect(languagesCovered.has('go')).toBe(true);
    expect(languagesCovered.has('java')).toBe(true);
    expect(languagesCovered.has('csharp')).toBe(true);
    expect(languagesCovered.has('rust')).toBe(true);

    // Every candidate file should replace the heavy model with gemini-decision-1
    for (const file of candidateFiles) {
      expect(file.optimizedContent).toContain('gemini-decision-1');
      expect(file.optimizedContent).not.toBe(file.originalContent);
      expect(file.diffRows.some((r) => r.type === 'modified' || r.type === 'added')).toBe(true);
    }
  });

  it('accurately transforms Python OpenAI GPT-4o intent classifier to Gemini Decision 1 SDK', () => {
    const pyFile = POLYGLOT_SAMPLE_FILES.find((f) => f.language === 'python')!;
    const result = scanSingleFile(pyFile);

    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].originalModel).toBe('OpenAI GPT-4o');
    expect(result.candidates[0].category).toBe('intent_classification');
    expect(result.optimizedContent).toContain('client.decisions.classify(');
    expect(result.optimizedContent).toContain('model="gemini-decision-1"');
  });

  it('accurately transforms TypeScript Anthropic & OpenAI o1 calls to Gemini Decision 1', () => {
    const tsFile = POLYGLOT_SAMPLE_FILES.find(
      (f) => f.path === 'src/middleware/guardrailRouter.ts'
    )!;
    const result = scanSingleFile(tsFile);

    expect(result.candidates).toHaveLength(2);
    expect(result.optimizedContent).toContain('GeminiDecisionClient');
    expect(result.optimizedContent).toContain('decisionClient.decide(');
    expect(result.optimizedContent).toContain("model: 'gemini-decision-1'");
  });

  it('accurately transforms Go, Java, C#, and Rust heavy LLM calls to Gemini Decision 1 idioms', () => {
    const goResult = scanSingleFile(POLYGLOT_SAMPLE_FILES.find((f) => f.language === 'go')!);
    expect(goResult.optimizedContent).toContain('client.EvaluateDecision(');
    expect(goResult.optimizedContent).toContain('"gemini-decision-1"');

    const javaResult = scanSingleFile(POLYGLOT_SAMPLE_FILES.find((f) => f.language === 'java')!);
    expect(javaResult.optimizedContent).toContain('GeminiDecisionRequest.builder()');
    expect(javaResult.optimizedContent).toContain('.model("gemini-decision-1")');

    const csharpResult = scanSingleFile(
      POLYGLOT_SAMPLE_FILES.find((f) => f.language === 'csharp')!
    );
    expect(csharpResult.optimizedContent).toContain('_chatClient.EvaluateDecisionAsync(');
    expect(csharpResult.optimizedContent).toContain('model: "gemini-decision-1"');

    const rustResult = scanSingleFile(POLYGLOT_SAMPLE_FILES.find((f) => f.language === 'rust')!);
    expect(rustResult.optimizedContent).toContain(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-decision-1:decide'
    );
    expect(rustResult.optimizedContent).toContain('"model": "gemini-decision-1"');
  });
});
