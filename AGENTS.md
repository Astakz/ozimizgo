# Architecture rules
- Keep editable documents in a separate TipTap module within Documents; the existing canvas viewer and public signing flow must remain independent to avoid regressions.
- Store editable drafts as owner-scoped JSON in the existing private documents bucket; never use a shared draft key across accounts.
- Import PDFs by reconstructing their extracted text, not overlaying replacement text on the original page; do not claim exact source-format fidelity or support scanned text without OCR.
- Pass prepared PDF Files to SignBuilder through router state so signing uses the edited bytes without a second upload selection.
