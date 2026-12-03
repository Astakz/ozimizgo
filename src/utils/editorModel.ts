export interface EditorDraft { version: 1; id: string; name: string; html: string; updatedAt: string; }
export function encodeDraft(draft: EditorDraft): Blob {
  return new Blob([JSON.stringify(draft)], { type: 'application/json' });
}
export function decodeDraft(text: string): EditorDraft {
  const draft = JSON.parse(text);
  if (draft.version !== 1 || typeof draft.id !== 'string' || typeof draft.name !== 'string' || typeof draft.html !== 'string' || typeof draft.updatedAt !== 'string') throw new Error('Invalid document');
  return draft;
}
export function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
export interface PdfTextRun { str: string; transform: number[]; hasEOL?: boolean; }
export function pdfRunsToHtml(runs: PdfTextRun[]): string {
  const lines: { y: number; runs: PdfTextRun[] }[] = [];
  for (const run of runs) {
    if (!run.str) continue;
    const y = run.transform[5];
    const line = lines.find(l => Math.abs(l.y - y) < 3);
    if (line) line.runs.push(run); else lines.push({ y, runs: [run] });
  }
  return lines.sort((a, b) => b.y - a.y).map(line => {
    const text = line.runs.sort((a, b) => a.transform[4] - b.transform[4]).map(r => r.str).join(' ');
    const size = Math.max(8, Math.min(72, Math.round(Math.abs(line.runs[0]?.transform[3] || 14))));
    return `<p><span style="font-size:${size}pt">${escapeText(text)}</span></p>`;
  }).join('');
}
