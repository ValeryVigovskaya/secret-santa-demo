import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { readEntry, updateEntry, type Preferences } from '../../../entities/draw';
import { PreferenceFields } from '../../../shared/ui/Fields';

function PreferenceEditor({ original, code }: { original: Preferences; code: string }) {
  const [wishes, setWishes] = useState(original.wishes);
  const [giftUrl, setGiftUrl] = useState(original.giftUrl);
  const [budget, setBudget] = useState(original.budget);
  const save = useMutation({
    mutationFn: () => updateEntry({ code, wishes, giftUrl, budget }),
    onSuccess: (entry) => {
      setWishes(entry.wishes);
      setGiftUrl(entry.giftUrl);
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <form className="form" onSubmit={submit}>
      <fieldset disabled={save.isPending}>
        <PreferenceFields wishes={wishes} giftUrl={giftUrl} budget={budget}
          onWishes={(value) => { save.reset(); setWishes(value); }}
          onGiftUrl={(value) => { save.reset(); setGiftUrl(value); }}
          onBudget={(value) => { save.reset(); setBudget(value); }} />
      </fieldset>
      {save.isSuccess && <p className="message-success" role="status">Изменения сохранены.</p>}
      {save.error && <p className="message-error" role="alert">{save.error.message}</p>}
      <button className="send" disabled={save.isPending}>
        {save.isPending ? 'Сохраняем…' : 'Сохранить изменения'}
      </button>
    </form>
  );
}

export function EditEntry() {
  const lookup = useMutation({ mutationFn: readEntry });
  if (lookup.data && lookup.variables) {
    return <PreferenceEditor original={lookup.data} code={lookup.variables} />;
  }
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      lookup.mutate(String(new FormData(event.currentTarget).get('code')));
    }}>
      <label className="field">
        <span>Личный код</span>
        <input name="code" type="text" autoComplete="off" placeholder="Код с корешка" required maxLength={24} />
      </label>
      {lookup.error && <p className="message-error" role="alert">{lookup.error.message}</p>}
      <button className="letter-button" disabled={lookup.isPending}>
        {lookup.isPending ? 'Проверяем…' : 'Открыть заявку'}
      </button>
    </form>
  );
}
