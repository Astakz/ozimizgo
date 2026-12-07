# Architecture rules
- Keep editable documents in a separate TipTap module within Documents; the existing canvas viewer and public signing flow must remain independent to avoid regressions.
- Store editable drafts as owner-scoped JSON in the existing private documents bucket; never use a shared draft key across accounts.
- Open original PDFs with PDF.js and DOCX with the full docx-preview layout; never reconstruct uploaded files into TipTap HTML, because this destroys original geometry. Existing HTML drafts remain independent.
- Native PDF-object editing and coordinate-aware OCR require a dedicated engine; do not substitute overlays or claim these capabilities until implemented and verified.
- Offer byte-identical original downloads; rendering and signed derivatives must never overwrite the original upload.
- Pass prepared PDF Files to SignBuilder through router state so signing uses the edited bytes without a second upload selection.
