import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { register } from '../../../entities/draw';
import { createSubmissionKey } from '../../../shared/lib/submission-key';
import { NameField, PreferenceFields } from '../../../shared/ui/Fields';

export function RegisterForm({ onRegistered }: { onRegistered: (code: string) => void }) {
  const [name, setName] = useState('');
  const [wishes, setWishes] = useState('');
  const [giftUrl, setGiftUrl] = useState('');
  const [budget, setBudget] = useState(1000);
  const lastSubmission = useRef<{ payload: string; key: string } | null>(null);
  const mutation = useMutation({
    mutationFn: (key: string) => register({ name, wishes, giftUrl, budget }, key),
    onSuccess: ({ code }) => onRegistered(code),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const payload = JSON.stringify([name.trim(), wishes.trim(), giftUrl.trim(), budget]);
    if (lastSubmission.current?.payload !== payload) {
      lastSubmission.current = { payload, key: createSubmissionKey() };
    }
    mutation.mutate(lastSubmission.current.key);
  }

  return (
    <form className="form" onSubmit={submit}>
      <fieldset disabled={mutation.isPending}>
        <NameField name={name} onChange={setName} />
        <PreferenceFields wishes={wishes} giftUrl={giftUrl} budget={budget}
          onWishes={setWishes} onGiftUrl={setGiftUrl} onBudget={setBudget} />
      </fieldset>
      {mutation.error && <p role="alert" className="message-error">{mutation.error.message}</p>}
      <button className="send" disabled={mutation.isPending}>
        <span className="env-icon" aria-hidden="true" />
        {mutation.isPending ? 'Отправляем…' : 'Запечатать и отправить'}
      </button>
    </form>
  );
}
