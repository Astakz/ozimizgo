# Architecture rules
- Keep editable documents in a separate TipTap module within Documents; the existing canvas viewer and public signing flow must remain independent to avoid regressions.
- Store editable drafts as owner-scoped JSON in the existing private documents bucket; never use a shared draft key across accounts.
- Open original PDFs with PDF.js and DOCX with the full docx-preview layout; never reconstruct uploaded files into TipTap HTML, because this destroys original geometry. Existing HTML drafts remain independent.
- Use Apryse WebViewer 12.3 in a separate native PDF editor module for existing-object editing; keep the PDF.js viewer independent, run WebViewer in demo mode until a paid Content Edit license is supplied, and never substitute overlays or HTML reconstruction.
- Offer byte-identical original downloads; rendering and signed derivatives must never overwrite the original upload.
- Pass prepared PDF Files to SignBuilder through router state so signing uses the edited bytes without a second upload selection.
- Use PDFNet TextSearch plus ContentReplacer on a unique word's native rectangle for precise replacement; the inline paragraph editor can reflow neighbouring lines, so precise changes must not use it.
- Isolate Apryse in its iframe constructor with a fresh host on retry, show loaded PDFs before content-edit preparation finishes, bound startup with timeouts, and use single-threaded WebAssembly; failed SDK scripts must not poison the app or hide documents indefinitely.
