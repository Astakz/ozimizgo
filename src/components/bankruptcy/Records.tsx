import { Plus, Trash2 } from 'lucide-react';
import { blankHolding, type FileData, type Holding } from './assessment';
import { type Summary } from './content';
import { type Schedule, terms } from './analysis';

export function ReportTable({ table, open = false }: { table: Schedule; open?: boolean }) {
  return (
    <details className='bk-card bk-records' open={open}>
      <summary>{table.title}</summary>
      <div className='bk-scroll' tabIndex={0} role='region' aria-label={table.title}>
        <table>
          <thead>
            <tr>{table.headings.map((v, j) => <th key={j} scope='col'>{v}</th>)}</tr>
          </thead>
          <tbody>
            {table.rows.map((row, i) => (
              <tr key={i}>{row.map((v, j) => <td key={j} data-label={table.headings[j]}>{v || '—'}</td>)}</tr>
            ))}
          </tbody>
          {table.total && (
            <tfoot>
              <tr>
                <td colSpan={table.headings.length}>{table.total}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </details>
  );
}
interface Props {
  s: Summary;
  patch: (x: Partial<FileData>) => void;
}
function Controls(
  { s, remove, add, title }: { s: Summary; remove?: () => void; add?: () => void; title: string },
) {
  return remove
    ? (
      <div className='bk-top'>
        <strong>{title}</strong>
        <button type='button' className='bk-link' onClick={remove}>
          <Trash2 size={16} />
          {s.t('Өшіру', 'Удалить', 'Remove')}
        </button>
      </div>
    )
    : (
      <button type='button' className='bk-soft bk-repeat' onClick={add}>
        <Plus size={16} />
        {title}
      </button>
    );
}
export function Inventory({ s, patch, sold = false }: Props & { sold?: boolean }) {
  const { t, day } = s, u = terms(t), key = sold ? 'disposed' : 'holdings', list = s.data[key];
  const save = (items: Holding[]) => patch({ [key]: items });
  const fields: [keyof Omit<Holding, 'category'>, string][] = [
    ['item', u.item],
    ['owner', u.owner],
    ['ownership', u.ownership],
    ['date', sold ? u.soldDate : u.bought],
    ['details', sold ? u.deal : u.details],
  ];
  return (
    <div className='bk-group'>
      <h4>{sold ? u.sold : u.current}</h4>
      <p className='bk-fine'>
        {t(
          'Жұбайыңызға тіркелген ортақ мүлікті де қосыңыз.',
          'Добавьте общее имущество, оформленное на супруга.',
          'Include jointly held assets registered to a spouse.',
        )}
      </p>
      {list.map((v, i) => {
        const update = (values: Partial<Holding>) =>
          save(list.map((item, j) => i === j ? { ...item, ...values } : item));
        return (
          <div className='bk-entry' key={i}>
            <Controls s={s} title={'№ ' + (i + 1)} remove={() => save(list.filter((_, j) => j !== i))} />
            <div className='bk-grid'>
              <label className='bk-field'>
                <span>{u.category}</span>
                <select
                  value={v.category}
                  onChange={(e) => update({ category: e.target.value as Holding['category'] })}
                >
                  {Object.entries(u.categories).map(([k, x]) => <option key={k} value={k}>{x}</option>)}
                </select>
              </label>
              {fields.map(([name, label]) => (
                <label className='bk-field' key={name}>
                  <span>{label}{name === 'item' ? ' *' : ''}</span>
                  <input
                    type={name === 'date' ? 'date' : 'text'}
                    min={name === 'date' ? '1900-01-01' : undefined}
                    max={name === 'date' ? day : undefined}
                    required={name === 'item'}
                    maxLength={100}
                    value={v[name]}
                    onChange={(e) => update({ [name]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          </div>
        );
      })}
      <Controls
        s={s}
        title={sold
          ? t('Мәміле қосу', 'Добавить сделку', 'Add transaction')
          : t('Мүлік қосу', 'Добавить имущество', 'Add asset')}
        add={() => save([...list, blankHolding()])}
      />
    </div>
  );
}
export function Receivables({ s, patch }: Props) {
  const { t, data } = s, u = terms(t), list = data.receivables;
  const fields = ['name', 'basis', 'amount'] as const;
  return (
    <div className='bk-group'>
      <h4>{u.received}</h4>
      {list.map((v, i) => (
        <div className='bk-entry' key={i}>
          <Controls
            s={s}
            title={'№ ' + (i + 1)}
            remove={() => patch({ receivables: list.filter((_, j) => j !== i) })}
          />
          <div className='bk-grid'>
            {fields.map((name, k) => (
              <label key={k} className='bk-field'>
                <span>{[u.receivableName, u.basis, u.balance + ' (₸)'][k]}{k === 1 ? '' : ' *'}</span>
                <input
                  required={k !== 1}
                  maxLength={k === 2 ? 20 : 100}
                  value={v[name]}
                  inputMode={k === 2 ? 'decimal' : 'text'}
                  onChange={(e) =>
                    patch({
                      receivables: list.map((r, j) => i === j ? { ...r, [name]: e.target.value } : r),
                    })}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      <Controls
        s={s}
        title={t('Дебитор қосу', 'Добавить дебитора', 'Add debtor')}
        add={() => patch({ receivables: [...list, { name: '', basis: '', amount: '' }] })}
      />
    </div>
  );
}
