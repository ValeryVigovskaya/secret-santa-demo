import { useId, type CSSProperties } from 'react';
import { rubles } from '../lib/format';

export function NameField({ name, onChange }: { name: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      <span>От кого <small>· ФИО</small></span>
      <input type="text" name="name" autoComplete="name" placeholder="Например, Анна Иванова"
        value={name} onChange={(event) => onChange(event.target.value)} required maxLength={120} />
    </label>
  );
}

export function PreferenceFields({ wishes, budget, giftUrl, onWishes, onBudget, onGiftUrl }: {
  wishes: string;
  budget: number;
  giftUrl: string;
  onWishes: (value: string) => void;
  onBudget: (value: number) => void;
  onGiftUrl: (value: string) => void;
}) {
  const rangeId = useId();
  return (
    <>
      <label className="field">
        <span>Меня обрадует…</span>
        <textarea name="wishes" placeholder="Что вас обрадует?" rows={3}
          value={wishes} onChange={(event) => onWishes(event.target.value)} maxLength={1000} required />
      </label>
      <label className="field">
        <span>Ссылка на подарок <span className="field-optional">необязательно</span></span>
        <input type="url" name="giftUrl" placeholder="https://…" inputMode="url"
          autoCapitalize="none" spellCheck={false} maxLength={2048}
          value={giftUrl} onChange={(event) => onGiftUrl(event.target.value)} />
      </label>
      <div className="budget">
        <div className="budget-head">
          <label htmlFor={rangeId}>Планируемый бюджет</label>
          <output htmlFor={rangeId}>{rubles.format(budget)}</output>
        </div>
        <input id={rangeId} type="range" min={500} max={1500} step={50}
          aria-valuetext={rubles.format(budget)} value={budget}
          style={{ '--pos': (budget - 500) / 10 + '%' } as CSSProperties}
          onChange={(event) => onBudget(event.target.valueAsNumber)} />
        <div className="ends" aria-hidden="true"><span>500 ₽</span><span>1 500 ₽</span></div>
      </div>
    </>
  );
}
