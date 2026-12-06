import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { checkRecipient, getRecipient } from '../../../entities/draw';
import { rubles } from '../../../shared/lib/format';

export function RevealResult({ averageBudget }: { averageBudget: number | null }) {
  const [unlockedCode, setUnlockedCode] = useState('');
  const [shakes, setShakes] = useState(0);
  const [shaking, setShaking] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const shakeButton = useRef<HTMLButtonElement>(null);
  const check = useMutation({ mutationFn: checkRecipient, onSuccess: (_, code) => setUnlockedCode(code) });
  const reveal = useMutation({ mutationFn: getRecipient });
  const recipient = reveal.data ?? check.data?.recipient;

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (recipient) resultHeading.current?.focus();
    else if (unlockedCode && !shaking && !reveal.isPending) shakeButton.current?.focus();
  }, [recipient, unlockedCode, shaking, reveal.isPending]);

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    check.mutate(String(new FormData(event.currentTarget).get('code')));
  }

  function shake() {
    if (shakes === 3) {
      reveal.mutate(unlockedCode);
      return;
    }
    const next = shakes + 1;
    setShakes(next);
    setShaking(true);
    timer.current = window.setTimeout(() => {
      setShaking(false);
      if (next === 3) reveal.mutate(unlockedCode);
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 360);
  }

  function logout() {
    window.clearTimeout(timer.current);
    setUnlockedCode('');
    setShakes(0);
    setShaking(false);
    check.reset();
    reveal.reset();
  }

  return <>
    <div className="topline">
      <img className="draw-stamp" src="/draw-wax-seal.webp" alt="Жеребьёвка завершена" width={118} height={118} />
      {unlockedCode && <button className="back" type="button" onClick={logout}>Выйти</button>}
    </div>
    <p className="draw-average">Среднее значение бюджета от опрошенных <strong>{averageBudget === null ? '—' : rubles.format(averageBudget)}</strong></p>
    {recipient ? <section>
      <h2 tabIndex={-1} ref={resultHeading}>Вы дарите подарок</h2>
      <div className="recipient-slip">
        <p className="hint">Получатель</p><p className="recipient-name slip-entry">{recipient.name}</p>
        <p className="hint">Пожелание</p><p className="recipient-wish slip-entry">{recipient.wishes}</p>
        {recipient.giftUrl && <a className="back" href={recipient.giftUrl} target="_blank" rel="noopener noreferrer">Открыть ссылку на подарок ↗</a>}
      </div>
    </section> : unlockedCode ? <section className="bag-view">
      <h2>Подарок ждёт</h2>
      <button ref={shakeButton} type="button" className="bag-button" onClick={shake} disabled={shaking || reveal.isPending}>
        <span className={shaking ? 'sack shaking' : 'sack'} aria-hidden="true"><span className="sack-neck" /><span className="sack-tie" /><span className="sack-star">✦</span></span>
        <span className="bag-label">{reveal.isPending ? 'Открываем…' : shakes === 3 ? 'Повторить открытие' : 'Потрясти мешок'}</span>
      </button>
      <p className="hint" role="status">{shakes ? `Нажатий: ${shakes} из 3` : 'Нажмите три раза, чтобы открыть имя.'}</p>
      {reveal.error && <p className="message-error" role="alert">{reveal.error.message}</p>}
    </section> : <section>
      <h2>Кому я дарю?</h2>
      <form onSubmit={login}>
        <label className="field">Личный код<input name="code" required placeholder="Код с корешка" autoComplete="off" maxLength={24} /></label>
        {check.error && <p className="message-error" role="alert">{check.error.message}</p>}
        <button className="send" disabled={check.isPending}>{check.isPending ? 'Проверяем…' : 'Узнать, кому дарю →'}</button>
      </form>
    </section>}
  </>;
}
