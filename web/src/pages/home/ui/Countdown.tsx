import { useEffect, useState } from 'react';
import { moscowDate } from '../../../shared/lib/format';

interface CountdownProps {
  closesAt: string;
  serverTime: string;
  observedAt: number;
  onDeadline: () => void;
  hidden?: boolean;
}

export function Countdown({ closesAt, serverTime, observedAt, onDeadline, hidden }: CountdownProps) {
  const initialSeconds = (Date.parse(closesAt) - Date.parse(serverTime)) / 1000;
  const [now, setNow] = useState(() => performance.now());
  const seconds = Math.max(0, Math.ceil(initialSeconds - Math.max(0, now - observedAt) / 1000));
  const finished = seconds === 0;

  useEffect(() => {
    const interval = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!finished) return;
    onDeadline();
    const interval = window.setInterval(onDeadline, 2500);
    return () => window.clearInterval(interval);
  }, [finished, onDeadline]);

  const segments = [
    { value: Math.floor(seconds / 86400), label: 'Дни' },
    { value: Math.floor(seconds / 3600) % 24, label: 'Часы' },
    { value: Math.floor(seconds / 60) % 60, label: 'Минуты' },
    { value: seconds % 60, label: 'Секунды' },
  ];

  return (
    <section className="countdown" hidden={hidden} aria-label="Срок регистрации">
      <div className="countdown-label">До конца регистрации</div>
      <dl className="countdown-grid" role="timer">
        {segments.map(({ value, label }) => (
          <div className="countdown-segment" key={label}>
            <dt>{label}</dt>
            <dd>{String(value).padStart(2, '0')}</dd>
          </div>
        ))}
      </dl>
      <p className="deadline"><time dateTime={closesAt}>{moscowDate.format(new Date(closesAt))}</time> МСК</p>
    </section>
  );
}
