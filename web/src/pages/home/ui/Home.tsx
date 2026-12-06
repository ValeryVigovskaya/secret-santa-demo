import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { drawStatusQuery } from '../../../entities/draw';
import { EditEntry } from '../../../features/edit-entry';
import { Receipt, RegisterForm } from '../../../features/register';
import { RevealResult } from '../../../features/reveal-result';
import { useSnow } from '../../../widgets/winter-scene';
import { Countdown } from './Countdown';

type Card = 'cover' | 'open' | 'edit' | 'opening' | 'sealing' | 'receipt';

// Deterministic positions avoid visual jumps when a query updates the page.
const snowfall = Array.from({ length: 68 }, (_, index) => {
  const varied = (factor: number) => ((index + 1) * factor) % 1;
  const depth = varied(0.618034);
  const duration = 10 + (1 - depth) * 17 + varied(0.414214) * 5;
  return {
    left: `${varied(0.754878) * 106 - 3}%`,
    '--flake-size': `${0.9 + depth * 3.2}px`,
    '--flake-opacity': 0.3 + depth * 0.57,
    '--flake-blur': `${depth > 0.84 ? 0.8 : 0.15}px`,
    '--flake-duration': `${duration}s`,
    '--flake-delay': `-${varied(0.277479) * duration}s`,
    '--flake-drift': `${(varied(0.324718) - 0.46) * 140}px`,
  } as CSSProperties;
});

export function Home() {
  const { data: status, error, refetch } = useQuery(drawStatusQuery());
  const [card, setCard] = useState<Card>('cover');
  const [code, setCode] = useState('');
  const transition = useRef<number | undefined>(undefined);
  const title = useRef<HTMLHeadingElement>(null);
  const snow = useSnow((state) => state.snow);
  const toggleSnow = useSnow((state) => state.toggleSnow);
  const refresh = useCallback(() => { void refetch(); }, [refetch]);
  const registration = status?.stage === 'registration';
  const keepReceipt = card === 'receipt' || card === 'sealing';

  useEffect(() => () => window.clearTimeout(transition.current), []);
  useEffect(() => {
    if (card === 'open' || card === 'edit' || status?.stage === 'drawn') title.current?.focus({ preventScroll: true });
  }, [card, status?.stage]);

  const toolbar = (
    <div className="postcard-toolbar">
      {registration && <Countdown {...status} onDeadline={refresh} hidden={card === 'edit' || keepReceipt} />}
      <button type="button" className="snow-switch" role="switch" aria-checked={snow} onClick={toggleSnow}>
        Снег <span className="snow-switch-track" aria-hidden="true" />
      </button>
    </div>
  );

  function animate(from: Card, to: Card, duration: number) {
    setCard(from);
    window.clearTimeout(transition.current);
    transition.current = window.setTimeout(
      () => setCard(to),
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : duration,
    );
  }

  return <main className="postcard-app">
    {snow && <div className="snow" aria-hidden="true">
      {snowfall.map((style, index) => <i key={index} style={style} />)}
    </div>}
    <div id="stage" className={keepReceipt ? card + ' receipt-stage' : card === 'opening' ? 'opening' : card === 'open' || card === 'edit' ? 'letter-spread' : ''}>
      {toolbar}
      {registration && (card === 'cover' || card === 'opening') && <section className="page cover" inert={card === 'opening'}>
        <div className="cover-details">
          <h1 className="sr">Тайный Санта</h1>
          <img className="hand-title" src="/postcard/title-ru.png" alt="" />
          <p className="greeting">С Новым годом!</p>
          <button type="button" className="open letter-button" onClick={() => animate('opening', 'open', 720)}>Открыть открытку <span className="chev" aria-hidden="true">→</span></button>
          <button type="button" className="letter-button letter-button-secondary" onClick={() => setCard('edit')}>Редактировать заявку</button>
        </div>
      </section>}
      {((registration && card !== 'cover' && card !== 'receipt') || card === 'sealing') && <section className="page spread" inert={card === 'sealing' || card === 'opening'}>
        <div className="artside" aria-hidden="true" />
        <div className="write">
          <div className="topline">
            <button type="button" className="back letter-back" onClick={() => setCard('cover')}>Назад</button>
            <span className="registration-note">Регистрация открыта</span>
          </div>
          {card === 'edit' ? <>
            <h2 ref={title} tabIndex={-1}>Редактировать заявку</h2>
            <EditEntry />
          </> : <>
            <h2 ref={title} tabIndex={-1}>Тайному Санте</h2>
            <RegisterForm onRegistered={(value) => { setCode(value); animate('sealing', 'receipt', 800); }} />
            <p className="hint receipt-hint">После отправки <strong>сохраните личный код</strong>.</p>
          </>}
        </div>
      </section>}
      {card === 'receipt' && status && <Receipt code={code} closesAt={status.closesAt} onDone={() => setCard('cover')} />}
      {!keepReceipt && status?.stage === 'drawn' && <section className="page spread draw-spread">
        <div className="artside" aria-hidden="true" />
        <div className="write draw-write"><RevealResult averageBudget={status.averageBudget} /></div>
      </section>}
      {!keepReceipt && (!status || status.stage === 'insufficient') && <section className="page spread">
        <div className="artside" aria-hidden="true" />
        <div className="write">
          {status ? <><h2>Жеребьёвка не состоялась</h2><p>Для обмена подарками нужно хотя бы два участника.</p></>
            : error ? <><p role="alert">{error.message}</p><button className="back" onClick={refresh}>Повторить</button></>
              : <p role="status">Загружаем розыгрыш…</p>}
        </div>
      </section>}
    </div>
  </main>;
}
