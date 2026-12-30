import { Decorations } from '@/appearance/Effects';
import { useAppearance } from '@/appearance/context';
import { useState, type ReactNode, type DragEvent } from 'react';
import { AlertCircle, CheckCircle2, CloudUpload, Loader2, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface PDFUploaderProps {
  onFileSelect: (file: File) => void;
  isProcessing: boolean;
  isProcessed: boolean;
  error: string | null;
  wrapDropZone?: (control: ReactNode) => ReactNode;
}

const extensions = '.pdf,.jpg,.jpeg,.png';
const accepted = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];

export function PDFUploader({ onFileSelect, isProcessing, isProcessed, error, wrapDropZone }: PDFUploaderProps) {
  const settings = useAppearance();
  const { t } = useTranslation();
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [invalid, setInvalid] = useState(false);

  function selectFile(file?: File) {
    if (!file || isProcessing) return;
    if (!accepted.includes(file.type) && !/\.(pdf|jpe?g|png)$/i.test(file.name)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setFileName(file.name);
    onFileSelect(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files[0]);
  }

  const message = invalid ? t('uploader.unsupported') : error;
  const compact = isProcessed || isProcessing;
  const Icon = isProcessing ? Loader2 : message ? AlertCircle : isProcessed ? CheckCircle2 : CloudUpload;
  const title = isProcessing ? t('uploader.processing') : message ? t('uploader.error')
    : isProcessed ? t('uploader.processed') : (
      <>
        <span className="home-upload__drop">{t('uploader.drop')}</span>
        <span className="home-upload__mobile">{t('uploader.mobile')}</span>
      </>
    );
  const action = message ? t('uploader.retry') : isProcessed ? t('uploader.replace') : t('uploader.choose');

  const events = {
    onDragOver(event: DragEvent<HTMLDivElement>) {
      event.preventDefault();
      if (!isProcessing) setIsDragging(true);
    },
    onDragLeave(event: DragEvent<HTMLDivElement>) {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
    },
    onDrop: drop,
  };
  const control = (
    <div
      className="home-upload"
      data-dragging={isDragging || undefined}
      data-error={!!message || undefined}
      data-compact={compact || undefined}
      aria-busy={isProcessing}
      {...(wrapDropZone ? {} : events)}
    >
      {!compact && <Decorations settings={settings}/> }
      <span className="home-upload__icon" aria-hidden="true">
        {!compact && !message ? (
          <img src="/folder.svg" alt="" width="116" height="93" />
        ) : (
          <Icon size={30} strokeWidth={1.7} className={isProcessing ? 'animate-spin' : undefined} />
        )}
      </span>
      <div role="status" aria-live="polite" className="home-upload__info">
        <strong>{title}</strong>
        <p id="upload-detail">
          {isProcessing ? t('uploader.extracting') : message || (isProcessed ? fileName : t('uploader.formats'))}
        </p>
      </div>
      {!isProcessing && (
        <>
          <span className="home-upload__button" aria-hidden="true">
            <Upload size={19} />{action}
          </span>
          <input
            type="file"
            accept={extensions}
            aria-label={action}
            aria-describedby="upload-detail"
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              selectFile(file);
            }}
          />
        </>
      )}
    </div>
  );
  return wrapDropZone ? <div {...events}>{wrapDropZone(control)}</div> : control;
}
