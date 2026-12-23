import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Globe2,
  ListFilter,
  Search,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { admin, useCopy, type Account, type Directory } from './control';
import { QuotaDialog } from './QuotaDialog';
import { ServiceControls } from './ServiceControls';
import './serviceScope.css';

function ChooseAccount({ select }: { select: (user: Account) => void }) {
  const t = useCopy();
  const [input, type] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(input.trim());
      setPage(0);
    }, 260);
    return () => clearTimeout(timer);
  }, [input]);
  const { data, isError, refetch } = useQuery({
    queryKey: ['oz-admin', 'list', search, 'all', 'new', page],
    queryFn: () => admin<Directory>('list', undefined, { search, filter: 'all', sort: 'new', page }),
    retry: 1,
    gcTime: 0,
  });
  const waiting = input.trim() !== search;
  const label = t(
    'Аты-жөні, email немесе ID бойынша іздеу',
    'Поиск по имени, email или ID',
    'Search by name, email or ID',
  );
  return (
    <div className="os-picker">
      <label>
        <Search />
        <input
          type="search"
          value={input}
          maxLength={180}
          placeholder={label}
          aria-label={label}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      {isError ? (
        <button className="oz-button" onClick={() => void refetch()}>
          {t('Қайталау', 'Повторить', 'Try again')}
        </button>
      ) : !data || waiting ? (
        <p role="status">{t('Іздеу…', 'Поиск…', 'Searching…')}</p>
      ) : !data.items.length ? (
        <p role="status">{t('Қолданушы табылмады', 'Никого не нашли', 'No matches')}</p>
      ) : (
        <div className="os-results">
          {data.items.map((u) => (
            <button key={u.id} disabled={u.admin || !u.id} onClick={() => select(u)}>
              <i>
                <UserRound />
              </i>
              <span>
                <b>{u.name}</b>
                <small>{u.email || u.id}</small>
              </span>
              {u.admin ? <small>{t('Әкімші', 'Администратор', 'Admin')}</small> : <ChevronRight />}
            </button>
          ))}
        </div>
      )}
      {!!data && !waiting && (page > 0 || data.count > 20) && (
        <div className="oz-pager">
          <button
            className="oz-button"
            aria-label={t('Артқа', 'Назад', 'Previous')}
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          <span>
            {page + 1} / {Math.ceil(data.count / 20)}
          </span>
          <button
            className="oz-button"
            aria-label={t('Әрі қарай', 'Далее', 'Next')}
            disabled={(page + 1) * 20 >= data.count}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}

// Both the list and any open editor are scoped to the same immutable account ID.
// An empty personal selection never renders the site-wide controls.
export function ServiceScope() {
  const t = useCopy();
  const [personal, setPersonal] = useState(false);
  const [target, setTarget] = useState<Account>();
  const [limits, setLimits] = useState(false);
  return (
    <section className="oz-card oz-ops oz-wide os-workspace" id="services">
      <div className="oz-between os-top">
        <div>
          <h2>
            <ListFilter />
            {t('Қызметтерді басқару', 'Управление сервисами', 'Service management')}
          </h2>
          <small>
            {personal
              ? t(
                  'Өзгерістер тек таңдалған қолданушыға қолданылады.',
                  'Изменения затронут только выбранный аккаунт.',
                  'Changes affect only the selected account.',
                )
              : t(
                  'Әкімшілерден басқа барлық қолданушыға қолданылады.',
                  'Для всех пользователей, кроме администраторов.',
                  'For everyone except administrators.',
                )}
          </small>
        </div>
        <div
          className="os-toggle"
          role="group"
          aria-label={t('Кімге қолданылады', 'Кому применить', 'Apply to')}
        >
          <button aria-pressed={!personal} onClick={() => setPersonal(false)}>
            <Globe2 />
            {t('Барлығына', 'Весь сайт', 'Entire site')}
          </button>
          <button aria-pressed={personal} onClick={() => setPersonal(true)}>
            <UserRound />
            {t('Жеке қолданушы', 'Пользователь', 'One user')}
          </button>
        </div>
      </div>
      {!personal ? (
        <ServiceControls key="global" embedded />
      ) : !target ? (
        <ChooseAccount select={setTarget} />
      ) : (
        <>
          <div className="os-selected">
            <i>
              <Check />
            </i>
            <div>
              <b>{target.name}</b>
              <small>{target.email || target.id}</small>
            </div>
            <button className="oz-button" onClick={() => setTarget(undefined)}>
              <UsersRound />
              {t('Басқа адам', 'Сменить', 'Change user')}
            </button>
            <button className="oz-button primary" onClick={() => setLimits(true)}>
              <ListFilter />
              {t('Күндік лимиттер', 'Дневные лимиты', 'Daily limits')}
            </button>
          </div>
          <ServiceControls key={target.id} user={target} embedded />
          {limits && <QuotaDialog key={'caps-' + target.id} user={target} close={() => setLimits(false)} />}
        </>
      )}
    </section>
  );
}
