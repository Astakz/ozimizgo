import i18n from '@/i18n';
import { verifyAIUse } from '@/components/admin/control';
import { locale } from '@/components/legal/labels';
import { supabase } from '@/integrations/supabase/client';

export async function extractTextFromImage(file: File): Promise<string> {
  const { error: message } = locale(
    i18n.language.startsWith('kk') ? 'kk' : i18n.language.startsWith('en') ? 'en' : 'ru',
  );
  try {
    await verifyAIUse('ocr');
  } catch (cause) {
    throw Error(message(cause));
  }
  const base64 = await fileToBase64(file);

  const { data, error } = await supabase.functions.invoke('ocr-extract', {
    body: {
      imageBase64: base64,
      mimeType: file.type || 'image/jpeg',
    },
  });

  window.dispatchEvent(new Event('oz-access'));
  if (error) {
    if (error.context instanceof Response) {
      const body = await error.context.json().catch(() => null);
      if (['limit', 'access', 'busy', 'usage'].includes(body?.error)) throw Error(message(body.error));
    }
    console.error('OCR error:', error);
    throw new Error('Ошибка распознавания текста на изображении');
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data?.text || '';
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Remove the data:...;base64, prefix
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Ошибка чтения файла'));
    reader.readAsDataURL(file);
  });
}
