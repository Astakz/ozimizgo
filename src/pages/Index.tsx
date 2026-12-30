import { AtlasHero, AtlasServices, AtlasPrivacy } from '@/appearance/atlas/Workspace';
import { useAppearance, useStyle } from '@/appearance/context';
import { Greeting, Music, SceneArt } from '@/appearance/Effects';
import { useAccess } from '@/components/admin/context';
import { showService } from '@/components/admin/services';
import { useCopy,formatDate } from '@/components/admin/control';
import { useServiceAction } from '@/components/admin/useServiceAction';
import { useEffect, useState, useRef } from 'react';
import { ScanCard } from '@/components/scanner/ScanCard';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { PDFUploader } from '@/components/PDFUploader';
import { ExtractedDataPreview } from '@/components/ExtractedDataPreview';
import { ObjectionDocument } from '@/components/ObjectionDocument';
import { extractTextFromPDF, extractNotarialData } from '@/utils/pdfParser';
import { generateObjectionDocumentText } from '@/utils/generateObjection';
import { extractTextFromImage } from '@/utils/imageOcr';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { ParsedDocument, NotarialData } from '@/types/notarial';
import { Link } from 'react-router-dom';
import { Calculator, HeartHandshake, Check, ChevronRight, Landmark, FileText, FilePenLine, FileSearch, ShieldCheck, Signature, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import './Index.css';

const shortcuts = [
  { to: '/documents', icon: FilePenLine, title: 'index.editPdf', detail: 'index.editHint' },
  { to: '/sign-builder', icon: Signature, title: 'documents.action.sendToSigner', detail: 'index.signHint' },
  { to: '/ai-lawyer', icon: Sparkles, title: 'nav.aiLawyer', detail: 'index.askHint' },
  { to: '/debtors', icon: FileSearch, title: 'nav.debtors', detail: 'index.debtorsHint' },
  { to: '/alimony', icon: HeartHandshake, title: 'nav.alimony', detail: 'index.alimonyHint' },
  { to: '/credit-request', icon: FileText, title: 'nav.creditRequest', detail: 'index.creditRequestHint' },
  { to: '/calculator', icon: Calculator, title: 'nav.calculator', detail: 'index.calculatorHint' },
  { to: '/bankruptcy', icon: Landmark, title: 'nav.bankruptcy', detail: 'index.bankruptcyHint' },
];

const steps = ['index.upload', 'index.review', 'index.result'];

function showStep(section: HTMLElement | null) {
  if (!section) return;
  section.focus({ preventScroll: true });
  section.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function isImageFile(file: File): boolean {
  return /^image\/(jpeg|jpg|png)$/.test(file.type) || /\.(jpe?g|png)$/i.test(file.name);
}

const Index = () => {
  const authorize = useServiceAction('objection');
  const { t } = useTranslation();
  const { user } = useAuth();
  const word=useCopy();
  const rules=useAccess()?.access.services;
  const rule=rules?.objection;
  const links=shortcuts.filter(({to})=>showService(to,rules));
  const [isProcessing, setIsProcessing] = useState(false);
  const [parsedDocument, setParsedDocument] = useState<ParsedDocument | null>(null);
  const [currentData, setCurrentData] = useState<NotarialData | null>(null);
  const [objectionText, setObjectionText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const extractedTextRef = useRef<string>('');
  const fileInfoRef = useRef<{ name: string; type: string }>({ name: '', type: '' });

  const upload = useRef<HTMLElement>(null);
  const review = useRef<HTMLElement>(null);
  const result = useRef<HTMLElement>(null);
  const look = useAppearance();
  const { quiet } = useStyle();
  const step = objectionText ? 2 : parsedDocument ? 1 : 0;

  useEffect(() => {
    if (step === 1) showStep(review.current);
    if (step === 2) showStep(result.current);
  }, [step]);

  const handleFileSelect = async (file: File) => {
    setIsProcessing(true);
    setError(null);
    setParsedDocument(null);
    setCurrentData(null);
    setObjectionText(null);

    try {
      let text: string;
      const isImage = isImageFile(file);
      fileInfoRef.current = { name: file.name, type: isImage ? 'image' : 'pdf' };

      if (isImage) {
        text = await extractTextFromImage(file);
      } else {
        text = await extractTextFromPDF(file);
      }
      
      if (!text || text.trim().length < 50) {
        throw new Error(t('index.fileEmpty'));
      }

      const parsed = extractNotarialData(text);
      extractedTextRef.current = text;
      setParsedDocument(parsed);
      setCurrentData(parsed.extractedData);

    } catch (err) {
      console.error('Error processing file:', err);
      setError(err instanceof Error ? err.message : t('index.processError'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDataChange = (updatedData: NotarialData) => {
    setCurrentData(updatedData);
    setObjectionText(null);
  };

  const handleGenerate = async () => {
    if (!rule && currentData && await authorize()) {
      const objection = generateObjectionDocumentText(currentData);
      setObjectionText(objection);

      if (user) {
        const { name, type } = fileInfoRef.current;
        const extractedText = extractedTextRef.current;
        try {
          const { generateSelectablePDF } = await import('@/utils/pdfDocumentGenerator');
          const pdfDoc = await generateSelectablePDF(objection, null);
          const pdfBlob = pdfDoc.output('blob');
          
          const fileName = `${user.id}/${crypto.randomUUID()}.pdf`;
          
          const { error: uploadError } = await supabase.storage
            .from('documents')
            .upload(fileName, pdfBlob, { contentType: 'application/pdf' });

          // Store storage path; signed URLs are generated on download (bucket is private)
          const fileUrl: string | null = uploadError ? null : fileName;

          const { error } = await supabase.from('documents').insert({
            user_id: user.id,
            original_filename: name,
            file_type: type,
            extracted_text: extractedText,
            generated_objection: objection,
            extracted_data: { ...currentData },
            file_url: fileUrl,
          });
          if (error) throw error;
          toast.success(t('index.savedToHistory'));
        } catch (saveErr) {
          console.error('Error saving document:', saveErr);
          toast.error(t('index.saveError'));
        }
      }
    }
  };

  // The objection form shares the home route with every other service.
  // Keep navigation available when just that form is disabled.
  if(rule) return <div className="home">
    <Header/>
    <main className="layout-width home-main">
      <div className="mx-auto w-full max-w-2xl mb-4"><ScanCard /></div>
      <section className="home-shortcuts surface mx-auto w-full max-w-2xl">
        <h1 className="font-bold text-xl p-3">{t('index.shortcuts')}</h1>
        {rule.mode!=='hidden'&&<div role="status" className="mx-3 my-2 rounded-xl bg-muted p-4 text-sm">
          <b>{t('header.title')}</b>
          <p>{rule.until?word('Үзіліс аяқталады','Пауза до','Paused until')+' '+formatDate(rule.until):word('Қызмет өшірілген','Сервис отключён','Service disabled')}</p>
          {rule.reason && <p>{rule.reason}</p>}
        </div>}
        {look.design==='atlas'?<AtlasServices links={links}/>:links.map(({to,icon:Icon,title,detail})=><Link to={to} key={to}>
          <span className="shortcut-icon"><Icon size={22}/></span>
          <span><strong>{t(title)}</strong><small>{t(detail)}</small></span><ChevronRight size={18}/>
        </Link>)}
        <Link to="/history">{word('Тарих','История','History')}</Link>
      </section>
    </main><Footer/>
  </div>;
  if(look.design==='atlas' && step===0) return <div className="home">
    <Header/>
    <main className="atlas-main">
      <section ref={upload} tabIndex={-1} aria-label={t('header.title')}>
        <PDFUploader onFileSelect={handleFileSelect} isProcessing={isProcessing} isProcessed={false} error={error}
          wrapDropZone={control => <AtlasHero settings={look} quiet={quiet}>{control}</AtlasHero>}/>
      </section>
      {links.length>0 && <AtlasServices links={links}/>}
      <AtlasPrivacy/>
    </main>
    <Footer/>
  </div>;
  return (
    <div className="home">
      <Header />
      <main className="layout-width home-main" data-step={step} data-reviewing={!!parsedDocument || undefined}>
        <div className="home-hero">
          {step === 0 ? <SceneArt settings={look} quiet={quiet}/> : <div className="home-hero__art" aria-hidden="true" />}
          <div className="home-hero__text">
            {step === 0 && <Greeting settings={look}/>}
            <h1>{t('header.title')}</h1>
            {!parsedDocument && (
              <p>
                <span className="wide-intro">{t('index.intro')}</span>
                <span className="mobile-intro">{t('index.shortIntro')}</span>
              </p>
            )}
            {step === 0 && <Music settings={look}/>}
          </div>
        </div>

        <div className="home-workspace">
          <section className="home-task surface" aria-label={t('index.howItWorks')} ref={upload} tabIndex={-1}>
            <ol className="home-steps">
              {steps.map((key, index) => {
                const label = (
                  <>
                    <span className="home-step-number" aria-hidden="true">
                      {index < step ? <Check size={16} /> : index + 1}
                    </span>
                    {t(key)}
                  </>
                );
                return (
                  <li key={key} aria-current={index === step ? 'step' : undefined}>
                    {index <= step && step > 0 ? (
                      <button type="button" onClick={() => showStep([upload, review, result][index].current)}>
                        {label}
                      </button>
                    ) : <span>{label}</span>}
                  </li>
                );
              })}
            </ol>
            <PDFUploader
              onFileSelect={handleFileSelect}
              isProcessing={isProcessing}
              isProcessed={!!parsedDocument}
              error={error}
            />
          </section>

          {!parsedDocument && (
            <aside className="home-aside">
              <ScanCard />
              {links.length>0 && <nav className="home-shortcuts surface" aria-labelledby="shortcut-title">
                <h2 id="shortcut-title">{t('index.shortcuts')}</h2>
                {links.map(({ to, icon: Icon, title, detail }) => (
                  <Link to={to} key={to}>
                    <span className="shortcut-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span><strong>{t(title)}</strong><small>{t(detail)}</small></span>
                    <ChevronRight className="shortcut-chevron" size={18} aria-hidden="true" />
                  </Link>
                ))}
              </nav>}
              <section className="home-privacy">
                <ShieldCheck size={24} strokeWidth={1.8} aria-hidden="true" />
                <div>
                  <h2>{t('index.privacy')}</h2>
                  <p>{t('index.privacyDetail')}</p>
                </div>
              </section>
            </aside>
          )}

          {parsedDocument && currentData && (
            <section ref={review} tabIndex={-1} aria-label={t('index.review')}>
              <ExtractedDataPreview
                data={currentData}
                errors={parsedDocument.errors}
                onDataChange={handleDataChange}
                onGenerate={handleGenerate}
              />
            </section>
          )}

          {objectionText && (
            <section ref={result} tabIndex={-1} aria-label={t('index.result')}>
              <ObjectionDocument documentText={objectionText} />
            </section>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Index;
