import { useRef } from 'react';
import { toast } from 'sonner';
import { useAccess } from './context';
import { consume, useCopy } from './control';
import type { ServiceKey } from './services';

export function useServiceError() {
  const t = useCopy();
  return (reason: string) => {
    if (reason === 'access') window.dispatchEvent(new Event('oz-access'));
    toast.error(
      reason === 'exhausted'
        ? t(
            'Бүгінгі мүмкіндік таусылды. Есеп түнгі 00:00-де жаңарады (Алматы).',
            'На сегодня все попытки использованы. Обновление в 00:00 по Алматы.',
            'No uses left today. Resets at midnight in Almaty.',
          )
        : reason === 'access'
          ? t('Қызмет қолжетімсіз', 'Сервис недоступен', 'Service unavailable')
          : t(
              'Тексеру мүмкін болмады. Қайталап көріңіз.',
              'Не удалось проверить доступ. Повторите попытку.',
              'Could not verify access. Try again.',
            ),
    );
  };
}

// Called only on a validated action, never on route render or an ordinary page refresh.
// Signature links and AI have their own transaction on the server.
export function useServiceAction(key: Exclude<ServiceKey, 'ai' | 'signing'>) {
  const active = useAccess()?.access.serviceQuotas;
  const waiting = useRef(false);
  const report = useServiceError();
  return async () => {
    if (!active) {
      report('usage');
      return false;
    }
    if (waiting.current) return false;
    waiting.current = true;
    try {
      await consume(key);
      return true;
    } catch (e) {
      report(e instanceof Error ? e.message : 'usage');
      return false;
    } finally {
      waiting.current = false;
    }
  };
}
