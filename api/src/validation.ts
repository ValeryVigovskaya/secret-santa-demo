import { BadRequestException } from '@nestjs/common';

export function fields(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('Проверьте данные формы.');
  }
  return value as Record<string, unknown>;
}

export function readName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ').normalize('NFC') : '';
  if (name.length > 120 || name.split(' ').filter(Boolean).length < 2) {
    throw new BadRequestException('Введите имя и фамилию.');
  }
  return name;
}

export function nameKey(name: string): string {
  return name.toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

function readGiftUrl(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const message = 'Введите полную ссылку на подарок, начиная с https:// или http://.';
  if (typeof value !== 'string') throw new BadRequestException(message);

  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > 2048) {
    throw new BadRequestException('Ссылка на подарок должна быть не длиннее 2048 символов.');
  }
  if (!/^https?:\/\/[^/\\\s]/i.test(trimmed) || /[\s\\]/u.test(trimmed)) {
    throw new BadRequestException(message);
  }
  const url = URL.parse(trimmed);
  if (!url || url.username || url.password) throw new BadRequestException(message);
  if (url.href.length > 2048) {
    throw new BadRequestException('Ссылка на подарок должна быть не длиннее 2048 символов.');
  }
  return url.href;
}

export function readPreferences(body: Record<string, unknown>) {
  const wishes = typeof body.wishes === 'string' ? body.wishes.trim() : '';
  if (!wishes || wishes.length > 1000) {
    throw new BadRequestException('Введите пожелание длиной от 1 до 1000 символов.');
  }
  const budget = body.budget;
  if (typeof budget !== 'number' || budget < 500 || budget > 1500 || budget % 50 !== 0) {
    throw new BadRequestException('Выберите бюджет от 500 до 1500 ₽ с шагом 50 ₽.');
  }
  return { wishes, budget, giftUrl: readGiftUrl(body.giftUrl) };
}

export function readCode(value: unknown): string {
  const code = typeof value === 'string' ? value.trim().toUpperCase().replaceAll('-', '') : '';
  if (!/^[0-9A-F]{16}$/.test(code)) {
    throw new BadRequestException('Проверьте личный код.');
  }
  return code;
}

export function readSubmissionKey(value: unknown): string {
  if (typeof value !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value)) {
    throw new BadRequestException('Обновите страницу и отправьте заявку ещё раз.');
  }
  return value.toLowerCase();
}
