import { useEffect, useRef, useState } from 'react';
import { moscowDate } from '../../../shared/lib/format';

export function Receipt({ code, closesAt, onDone }: { code: string; closesAt: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const codeRef = useRef<HTMLParagraphElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      const selection = window.getSelection();
      if (codeRef.current && selection) {
        const range = document.createRange();
        range.selectNodeContents(codeRef.current);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  }

  return <section className="page done arrive" aria-label="Открытка отправлена">
    <div className="envelope" aria-hidden="true"><div className="flap" />
      <img className="receipt-wax-seal" src="/postcard/sent-wax-seal.webp" alt="" width={126} height={126} />
    </div>
    <div className="ticket">
      <h2 ref={heading} tabIndex={-1}>Ваш личный код</h2>
      <p className="code" ref={codeRef}>{code}</p>
      <p>Сохраните код или сфотографируйте корешок.</p>
      <p className="return-date">Возвращайтесь за именем получателя<br />
        <strong><time dateTime={closesAt}>{moscowDate.format(new Date(closesAt))}</time> МСК</strong>
      </p>
      <div className="code-actions">
        <button type="button" className="copy" onClick={copy}>Скопировать код</button>
        <a
          className="copy"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(`Личный код для игры «Тайный Санта»\r\n\r\n${code}\r\n`)}`}
          download="secret-santa-code.txt"
        >Скачать код (.txt)</a>
      </div>
      {copied && <span role="status"> Код скопирован</span>}
    </div>
    <button className="repeat" type="button" onClick={onDone}>Готово</button>
  </section>;
}
