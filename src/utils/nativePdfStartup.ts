/** Bound SDK work that may never settle after a worker or resource failure. */
export function withPdfStartupTimeout<T>(work: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('PDF_STARTUP_TIMEOUT')), milliseconds);
    work.then(value => { clearTimeout(timer); resolve(value); }, reason => { clearTimeout(timer); reject(reason); });
  });
}

/** A loaded document must be visible while the separate content-edit worker starts. */
export async function prepareNativePdfEditing(onDocumentReady: () => void, startEditing: () => Promise<void>, milliseconds = 45000) {
  onDocumentReady();
  await withPdfStartupTimeout(Promise.resolve().then(startEditing), milliseconds);
}