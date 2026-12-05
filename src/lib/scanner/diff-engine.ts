import { AlignedDiffRow, DiffToken } from '../types';

/**
 * Computes token-level diff between two lines so changed identifiers/strings
 * can be highlighted inside modified lines just like VS Code's diff editor.
 */
export function computeTokenDiff(
  oldLine: string,
  newLine: string
): { oldTokens: DiffToken[]; newTokens: DiffToken[] } {
  if (oldLine === newLine) {
    return {
      oldTokens: [{ text: oldLine, changed: false }],
      newTokens: [{ text: newLine, changed: false }],
    };
  }

  // Split by word/whitespace/punctuation boundaries
  const tokenize = (str: string) => str.match(/(\s+|\w+|[^\s\w]+)/g) || [];
  const oldParts = tokenize(oldLine);
  const newParts = tokenize(newLine);

  let prefixLen = 0;
  const minLen = Math.min(oldParts.length, newParts.length);
  while (prefixLen < minLen && oldParts[prefixLen] === newParts[prefixLen]) {
    prefixLen++;
  }

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    oldParts[oldParts.length - 1 - suffixLen] === newParts[newParts.length - 1 - suffixLen]
  ) {
    suffixLen++;
  }

  const buildTokens = (parts: string[]): DiffToken[] => {
    const tokens: DiffToken[] = [];
    const prefixText = parts.slice(0, prefixLen).join('');
    const middleText = parts.slice(prefixLen, parts.length - suffixLen).join('');
    const suffixText = suffixLen > 0 ? parts.slice(parts.length - suffixLen).join('') : '';

    if (prefixText) tokens.push({ text: prefixText, changed: false });
    if (middleText) tokens.push({ text: middleText, changed: true });
    if (suffixText) tokens.push({ text: suffixText, changed: false });

    return tokens.length > 0 ? tokens : [{ text: '', changed: true }];
  };

  return {
    oldTokens: buildTokens(oldParts),
    newTokens: buildTokens(newParts),
  };
}

/**
 * Computes an aligned side-by-side & inline diff table with synchronized
 * oldLineNumber and newLineNumber values.
 */
export function computeAlignedDiff(
  originalContent: string,
  optimizedContent: string
): AlignedDiffRow[] {
  const oldLines = originalContent.replace(/\r\n/g, '\n').split('\n');
  const newLines = optimizedContent.replace(/\r\n/g, '\n').split('\n');

  // LCS matrix for line-level alignment (with prefix/suffix trimming for large files)
  const m = oldLines.length;
  const n = newLines.length;

  type RawOp =
    | { kind: 'equal'; oldIdx: number; newIdx: number }
    | { kind: 'delete'; oldIdx: number }
    | { kind: 'insert'; newIdx: number };

  const ops: RawOp[] = [];

  if (m * n > 160000) {
    // Fast line-by-line alignment for very large files (>400 lines)
    const maxLen = Math.max(m, n);
    for (let idx = 0; idx < maxLen; idx++) {
      if (idx < m && idx < n) {
        if (oldLines[idx] === newLines[idx]) {
          ops.push({ kind: 'equal', oldIdx: idx, newIdx: idx });
        } else {
          ops.push({ kind: 'delete', oldIdx: idx });
          ops.push({ kind: 'insert', newIdx: idx });
        }
      } else if (idx < m) {
        ops.push({ kind: 'delete', oldIdx: idx });
      } else if (idx < n) {
        ops.push({ kind: 'insert', newIdx: idx });
      }
    }
  } else {
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (oldLines[i] === newLines[j]) {
          dp[i][j] = 1 + dp[i + 1][j + 1];
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (oldLines[i] === newLines[j]) {
        ops.push({ kind: 'equal', oldIdx: i, newIdx: j });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ kind: 'delete', oldIdx: i });
        i++;
      } else {
        ops.push({ kind: 'insert', newIdx: j });
        j++;
      }
    }
    while (i < m) {
      ops.push({ kind: 'delete', oldIdx: i++ });
    }
    while (j < n) {
      ops.push({ kind: 'insert', newIdx: j++ });
    }
  }

  // Pair adjacent delete + insert runs into side-by-side 'modified' rows
  const rows: AlignedDiffRow[] = [];
  let idx = 0;
  let rowIndex = 0;

  while (idx < ops.length) {
    const op = ops[idx];
    if (op.kind === 'equal') {
      const text = oldLines[op.oldIdx];
      rows.push({
        rowIndex: rowIndex++,
        type: 'unchanged',
        oldLineNumber: op.oldIdx + 1,
        newLineNumber: op.newIdx + 1,
        oldText: text,
        newText: text,
      });
      idx++;
    } else {
      const deletes: number[] = [];
      const inserts: number[] = [];
      while (idx < ops.length && ops[idx].kind !== 'equal') {
        const current = ops[idx];
        if (current.kind === 'delete') deletes.push(current.oldIdx);
        if (current.kind === 'insert') inserts.push(current.newIdx);
        idx++;
      }

      const maxPair = Math.max(deletes.length, inserts.length);
      for (let k = 0; k < maxPair; k++) {
        const hasOld = k < deletes.length;
        const hasNew = k < inserts.length;
        if (hasOld && hasNew) {
          const oldText = oldLines[deletes[k]];
          const newText = newLines[inserts[k]];
          const { oldTokens, newTokens } = computeTokenDiff(oldText, newText);
          rows.push({
            rowIndex: rowIndex++,
            type: 'modified',
            oldLineNumber: deletes[k] + 1,
            newLineNumber: inserts[k] + 1,
            oldText,
            newText,
            oldTokens,
            newTokens,
          });
        } else if (hasOld) {
          const oldText = oldLines[deletes[k]];
          rows.push({
            rowIndex: rowIndex++,
            type: 'removed',
            oldLineNumber: deletes[k] + 1,
            newLineNumber: null,
            oldText,
            newText: '',
            oldTokens: [{ text: oldText, changed: true }],
          });
        } else if (hasNew) {
          const newText = newLines[inserts[k]];
          rows.push({
            rowIndex: rowIndex++,
            type: 'added',
            oldLineNumber: null,
            newLineNumber: inserts[k] + 1,
            oldText: '',
            newText,
            newTokens: [{ text: newText, changed: true }],
          });
        }
      }
    }
  }

  // For large files (>120 rows), focus on hunks around changed rows (±8 context lines)
  if (rows.length > 120) {
    const changedIndices = rows
      .map((r, i) => (r.type !== 'unchanged' ? i : -1))
      .filter((i) => i !== -1);

    if (changedIndices.length > 0) {
      const keepSet = new Set<number>();
      for (const cIdx of changedIndices) {
        const start = Math.max(0, cIdx - 6);
        const end = Math.min(rows.length - 1, cIdx + 6);
        for (let k = start; k <= end; k++) {
          keepSet.add(k);
        }
      }
      return rows
        .filter((_, i) => keepSet.has(i))
        .map((r, newIdx) => ({ ...r, rowIndex: newIdx }));
    }
  }

  return rows;
}

/**
 * Generates a standard Git unified patch (.patch) across one or more modified files
 * that can be downloaded and applied via `git apply gemini-decision-1.patch`.
 */
export function generateUnifiedGitPatch(
  files: { path: string; content: string; originalContent?: string }[],
  meta?: { title?: string; headBranch?: string; baseBranch?: string }
): string {
  const headerLines: string[] = [];
  if (meta?.title) {
    headerLines.push(`# Subject: [PATCH] ${meta.title}`);
  }
  if (meta?.headBranch && meta?.baseBranch) {
    headerLines.push(`# Branch: ${meta.headBranch} -> ${meta.baseBranch}`);
  }
  if (headerLines.length > 0) {
    headerLines.push('');
  }

  const filePatches = files.map((file) => {
    const newLines = file.content.replace(/\r\n/g, '\n').split('\n');
    const oldLines = file.originalContent
      ? file.originalContent.replace(/\r\n/g, '\n').split('\n')
      : newLines;

    const rows = computeAlignedDiff(
      oldLines.join('\n'),
      newLines.join('\n')
    );

    const diffBody: string[] = [
      `diff --git a/${file.path} b/${file.path}`,
      `--- a/${file.path}`,
      `+++ b/${file.path}`,
      `@@ -1,${oldLines.length} +1,${newLines.length} @@`,
    ];

    for (const row of rows) {
      if (row.type === 'unchanged') {
        diffBody.push(` ${row.oldText}`);
      } else if (row.type === 'removed') {
        diffBody.push(`-${row.oldText}`);
      } else if (row.type === 'added') {
        diffBody.push(`+${row.newText}`);
      } else if (row.type === 'modified') {
        diffBody.push(`-${row.oldText}`);
        diffBody.push(`+${row.newText}`);
      }
    }

    return diffBody.join('\n');
  });

  return [...headerLines, ...filePatches, ''].join('\n');
}
