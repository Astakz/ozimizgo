import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FileText, Copy, Download, Check, Printer, Loader2, Eye } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ObjectionSignaturePad } from './objection/ObjectionSignaturePad';
import { PDFPreviewModal } from './PDFPreviewModal';
import { generateSelectablePDF } from '@/utils/pdfDocumentGenerator';
import { useTranslation } from 'react-i18next';
import type { DocumentSection } from '@/utils/generateObjection';
import { DesignPicker, DesignedPages } from './objection/DesignPicker';
import { useObjectionDesign } from './objection/useObjectionDesign';
import './ObjectionDocument.css';

interface ObjectionDocumentProps {
  documentText: string;
  documentSections?: DocumentSection[];
}

export function ObjectionDocument({ documentText }: ObjectionDocumentProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const design = useObjectionDesign(documentText, signatureDataUrl);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const { toast } = useToast();
  const documentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => { if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl); };
  }, [pdfBlobUrl]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(documentText);
    setCopied(true);
    toast({ title: t('objection.copiedTitle'), description: t('objection.copiedDesc') });
    setTimeout(() => setCopied(false), 2000);
  };

  const generatePDFDocument = useCallback(async () => {
    return generateSelectablePDF(documentText, signatureDataUrl, { preserveSignatureQuality: true });
  }, [documentText, signatureDataUrl]);

  const handlePreviewPDF = async () => {
    setIsGeneratingPDF(true);
    setIsPreviewOpen(true);
    if (pdfBlobUrl) { URL.revokeObjectURL(pdfBlobUrl); setPdfBlobUrl(null); }
    try {
      const doc = await generatePDFDocument();
      const blob = doc.output('blob');
      setPdfBlobUrl(URL.createObjectURL(blob));
    } catch (error) {
      console.error('PDF generation error:', error);
      toast({ title: t('common.error'), description: t('objection.pdfError'), variant: 'destructive' });
      setIsPreviewOpen(false);
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const handleDownloadFromPreview = () => {
    if (pdfBlobUrl) {
      const link = document.createElement('a');
      link.href = pdfBlobUrl;
      link.download = 'Возражение_на_исполнительную_надпись.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast({ title: t('objection.pdfDownloaded'), description: t('objection.pdfDownloadedDesc') });
    }
  };

  const handleDownloadPDF = async () => {
    setIsGeneratingPDF(true);
    try {
      const doc = await generatePDFDocument();
      doc.save('Возражение_на_исполнительную_надпись.pdf');
      toast({ title: t('objection.pdfDownloaded'), description: t('objection.pdfDownloadedDesc') });
    } catch (error) {
      console.error('PDF generation error:', error);
      toast({ title: t('common.error'), description: t('objection.pdfError'), variant: 'destructive' });
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html><html><head><title>${t('header.title')}</title>
        <style>
          @page { size: A4; margin: 2cm; }
          body { font-family: 'Times New Roman', Times, serif; font-size: 14pt; line-height: 1.8; padding: 2cm; }
          .header { text-align: right; margin-bottom: 30px; }
          .header-line { margin: 2px 0; } .header-italic { font-style: italic; } .header-bold { font-weight: bold; }
          .title { text-align: center; font-weight: bold; font-size: 16pt; margin: 20px 0 10px 0; }
          .subtitle { text-align: center; font-style: italic; margin: 5px 0; }
          .body-text { text-align: justify; margin: 15px 0; text-indent: 30px; }
          .body-text-no-indent { text-align: justify; margin: 15px 0; }
          .signed-line { padding-top: 65px; break-inside: avoid; }
          .signed-line span { position: relative; white-space: nowrap; }
          .signed-line img { position: absolute; left: 6%; width: 88%; bottom: .1em; }
          @media print { body { padding: 0; } }
        </style></head><body>
        <div class="document-content">${formatForPrint(documentText, signatureDataUrl)}</div>
        </body></html>
      `);
      printWindow.document.close();
      printWindow.print();
    }
  };

  const formatForPrint = (text: string, signature: string | null): string => {
    const lines = text.split('\n');
    let html = '';
    let inHeader = true;
    let headerContent = '';
    for (const line of lines) {
      if (line.trim() === '') {
        if (inHeader && headerContent) { html += `<div class="header">${headerContent}</div>`; headerContent = ''; inHeader = false; }
        continue;
      }
      if (inHeader && line.startsWith('                                                                     ')) {
        const content = line.trim();
        if (content.includes('Нотариусу') || content.includes('Лицензия') || content.includes('ИИН') || content.includes('Эл. почта')) {
          headerContent += `<div class="header-line header-italic">${content}</div>`;
        } else if (content.includes('от:')) {
          headerContent += `<div class="header-line header-bold">${content}</div>`;
        } else { headerContent += `<div class="header-line">${content}</div>`; }
      } else if (line.includes('ВОЗРАЖЕНИЕ') || line.includes('ПРОШУ ВАС')) {
        inHeader = false; html += `<div class="title">${line.trim()}</div>`;
      } else if (line.includes('на исполнительную надпись нотариуса') || line.match(/^\s+№\s/)) {
        html += `<div class="subtitle">${line.trim()}</div>`;
      } else if (line.includes('Подпись:')) {
        html += signature
          ? `<p class="body-text-no-indent signed-line">Подпись: <span>____________________<img src="${signature}" alt="Подпись" /></span></p>`
          : '<p class="body-text-no-indent">Подпись: ____________________</p>';
      } else { inHeader = false; html += `<p class="body-text-no-indent">${line}</p>`; }
    }
    return html;
  };

  const renderFormattedDocument = () => {
    const lines = documentText.split('\n');
    const elements: JSX.Element[] = [];
    let headerLines: string[] = [];
    let inHeader = true;
    let key = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.trim() === '') {
        if (inHeader && headerLines.length > 0) {
          elements.push(
            <div key={key++} className="text-right mb-8">
              {headerLines.map((hl, idx) => {
                const content = hl.trim();
                let className = "text-sm leading-relaxed";
                if (content.includes('Нотариусу') || content.includes('Лицензия') || content.includes('ИИН') || content.includes('Эл. почта')) className += " italic";
                else if (content.includes('от:')) className += " font-bold";
                return <div key={idx} className={className}>{content}</div>;
              })}
            </div>
          );
          headerLines = []; inHeader = false;
        }
        continue;
      }
      if (inHeader && line.startsWith('                                                                     ')) { headerLines.push(line); }
      else if (line.includes('ВОЗРАЖЕНИЕ') && !line.includes('на исполнительную')) { inHeader = false; elements.push(<h1 key={key++} className="text-center font-bold text-xl mt-8 mb-2">{line.trim()}</h1>); }
      else if (line.includes('ПРОШУ ВАС')) { elements.push(<h2 key={key++} className="text-center font-bold text-lg mt-8 mb-4">{line.trim()}</h2>); }
      else if (line.includes('на исполнительную надпись нотариуса')) { elements.push(<div key={key++} className="text-center italic text-sm mb-1">{line.trim()}</div>); }
      else if (line.match(/^\s+№\s/)) { elements.push(<div key={key++} className="text-center italic text-sm mb-6">{line.trim()}</div>); }
      else if (line.includes('На основании выше сказанного')) { elements.push(<p key={key++} className="text-sm leading-relaxed mt-6 mb-2">{line}</p>); }
      else if (line.includes('Подпись:')) {
        elements.push(
          <div key={key++} className="mt-2 text-sm">
            {signatureDataUrl ? (
              <div className="pt-14">Подпись:{' '}
                <span className="relative whitespace-nowrap">____________________
                  <img src={signatureDataUrl} alt="Подпись" className="absolute bottom-[.1em] left-[6%] w-[88%]" />
                </span>
              </div>
            ) : <div>Подпись: ____________________</div>}
          </div>
        );
      } else if (line.includes('«____»')) { elements.push(<div key={key++} className="mt-4 text-sm">{line}</div>); }
      else { inHeader = false; elements.push(<p key={key++} className="text-sm leading-relaxed text-justify my-3">{line}</p>); }
    }
    return elements;
  };

  return (
    <>
      <Card className="objection-result">
        <CardHeader className="objection-result__header">
          <CardTitle className="objection-result__title">
            <span><FileText size={21} aria-hidden="true" /></span>
            {t('objection.title')}
          </CardTitle>
          <div className="objection-result__tools">
            <Button variant="ghost" onClick={handleCopy} className="objection-copy">
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              <span aria-live="polite">{copied ? t('objection.copied') : t('objection.copy')}</span>
            </Button>
            <Button variant="ghost" onClick={design.original ? handlePrint : design.print} disabled={!design.original && !design.pages}>
              <Printer aria-hidden="true" />{t('objection.print')}
            </Button>
          </div>
        </CardHeader>
        <DesignPicker value={design.style} onChange={design.setStyle} disabled={isGeneratingPDF || isPreviewOpen} />
        <CardContent className="objection-result__body">
          <section className="objection-sign" aria-label={t('signature.title')}>
            <ObjectionSignaturePad onSignatureChange={setSignatureDataUrl} />
            <div className="objection-sign__note" role="status" data-signed={!!signatureDataUrl}>
              <span className="objection-sign__hint">{t('signature.footer')}</span>
              {signatureDataUrl && (
                <span className="objection-sign__success">
                  <Check size={17} aria-hidden="true" />{t('signature.added')}
                </span>
              )}
            </div>
            <div className="objection-result__actions">
              <Button variant="outline" onClick={design.original ? handlePreviewPDF : () => setIsPreviewOpen(true)} disabled={isGeneratingPDF || !design.ready}>
                <Eye aria-hidden="true" />{t('objection.preview')}
              </Button>
              <Button onClick={design.original ? handleDownloadPDF : design.download} disabled={isGeneratingPDF || !design.ready} className="objection-download">
                {isGeneratingPDF ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                {isGeneratingPDF ? t('objection.generating') : t('objection.download')}
              </Button>
            </div>
          </section>
          {!design.original ? (
            <DesignedPages text={documentText} pages={design.pages} error={design.error} retry={design.retry} />
          ) : (
          <div className="legal-document objection-result__paper">
            <div ref={documentRef} className="max-w-[800px] mx-auto bg-white shadow-lg border border-gray-200 p-4 sm:p-8 md:p-12 relative" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
              <img src="/watermark-logo.png" alt="" className="absolute top-2 left-2 sm:top-4 sm:left-4 w-12 h-12 sm:w-16 sm:h-16 opacity-15 pointer-events-none select-none" aria-hidden="true" />
              {renderFormattedDocument()}
            </div>
          </div>
          )}
        </CardContent>
      </Card>
      <PDFPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        pdfBlobUrl={design.original ? pdfBlobUrl : design.url}
        onDownload={design.original ? handleDownloadFromPreview : design.download}
        isLoading={isGeneratingPDF}
      />
    </>
  );
}
