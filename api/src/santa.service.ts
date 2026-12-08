import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { BadRequestException, ConflictException, NotFoundException, Injectable, Logger, OnModuleDestroy, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { openDatabase, registrationDeadline, transaction } from './database.js';
import { fields, nameKey, readCode, readName, readPreferences, readSubmissionKey } from './validation.js';

interface EventState {
  closes_at: number;
  outcome: 'drawn' | 'insufficient' | null;
  average_budget: number | null;
}

interface Participant {
  id: number;
  wishes: string;
  budget: number;
  giftUrl: string;
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

@Injectable()
export class SantaService implements OnModuleInit, OnModuleDestroy {
  private readonly database = openDatabase();
  private readonly logger = new Logger(SantaService.name);
  private deadlineTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    transaction(this.database, () => {
      const existing = this.database.prepare('SELECT id FROM event WHERE id = 1').get();
      if (!existing) {
        this.database.prepare('INSERT INTO event (id, closes_at, code_seed) VALUES (1, ?, ?)')
          .run(registrationDeadline(Date.now()), randomBytes(32).toString('hex'));
      }
    });
  }

  onModuleInit() {
    this.scheduleFinalization();
  }

  onModuleDestroy() {
    clearTimeout(this.deadlineTimer);
    this.database.close();
  }

  status() {
    const event = this.finalizeIfDue();
    return {
      stage: event.outcome ?? 'registration',
      closesAt: new Date(event.closes_at).toISOString(),
      serverTime: new Date().toISOString(),
      averageBudget: event.average_budget,
    };
  }

  register(input: unknown, submissionKey: unknown) {
    const body = fields(input);
    const name = readName(body.name);
    const { wishes, budget, giftUrl = '' } = readPreferences(body);
    const key = readSubmissionKey(submissionKey);
    const submissionHash = sha256(key);
    // Keep the original payload hash for submissions made without a gift URL.
    const payload = giftUrl ? [name, wishes, budget, giftUrl] : [name, wishes, budget];
    const payloadHash = sha256(JSON.stringify(payload));

    return transaction(this.database, () => {
      const existing = this.database.prepare(
        'SELECT original_payload_hash, code_hash FROM participant WHERE submission_hash = ?',
      ).get(submissionHash);
      if (existing && existing.original_payload_hash !== payloadHash) {
        throw new ConflictException('Эта отправка уже связана с другой заявкой.');
      }

      const seed = this.database.prepare('SELECT code_seed FROM event WHERE id = 1').get()?.code_seed;
      if (typeof seed !== 'string') throw new Error('Event code seed is missing.');
      const code = createHmac('sha256', seed).update(key).digest('hex').slice(0, 16).toUpperCase();

      if (existing && existing.code_hash !== sha256(code)) {
        throw new ConflictException('Код этой заявки был заменён администратором.');
      }

      if (!existing) {
        this.requireRegistration();
        this.database.prepare(`
          INSERT INTO participant (name, name_key, wishes, budget, gift_url, code_hash, submission_hash, original_payload_hash)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(name, nameKey(name), wishes, budget, giftUrl, sha256(code), submissionHash, payloadHash);
      }

      return { code: code.replace(/(.{4})(?=.)/g, '$1-') };
    });
  }

  findEntries(input: unknown) {
    const name = nameKey(readName(fields(input).name));
    const matches = this.database.prepare(`
      SELECT id, name, wishes, budget
      FROM participant WHERE name_key = ? ORDER BY id LIMIT 51
    `).all(name);
    return { entries: matches.slice(0, 50), truncated: matches.length > 50 };
  }

  rotateCode(input: unknown) {
    const body = fields(input);
    const id = body.id;
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) {
      throw new BadRequestException('Укажите ID заявки.');
    }
    const name = nameKey(readName(body.name));
    return transaction(this.database, () => {
      const existing = this.database.prepare('SELECT id FROM participant WHERE id = ? AND name_key = ?')
        .get(id, name);
      if (!existing) throw new NotFoundException('Заявка не найдена.');
      const hashExists = this.database.prepare('SELECT id FROM participant WHERE code_hash = ?');
      let code: string;
      let hash: string;
      do {
        code = randomBytes(8).toString('hex').toUpperCase();
        hash = sha256(code);
      } while (hashExists.get(hash));
      this.database.prepare('UPDATE participant SET code_hash = ? WHERE id = ?').run(hash, id);
      return { code: code.replace(/(.{4})(?=.)/g, '$1-') };
    });
  }

  getEntry(input: unknown) {
    this.requireRegistration();
    const { wishes, budget, giftUrl } = this.authenticate(fields(input));
    return { wishes, budget, giftUrl };
  }

  updateEntry(input: unknown) {
    const body = fields(input);
    const { wishes, budget, giftUrl } = readPreferences(body);
    return transaction(this.database, () => {
      this.requireRegistration();
      const current = this.authenticate(body);
      const savedGiftUrl = giftUrl ?? current.giftUrl;
      this.database.prepare('UPDATE participant SET wishes = ?, budget = ?, gift_url = ? WHERE id = ?')
        .run(wishes, budget, savedGiftUrl, current.id);
      return { wishes, budget, giftUrl: savedGiftUrl };
    });
  }

  result(input: unknown, reveal: boolean) {
    const event = this.finalizeIfDue();
    if (event.outcome !== 'drawn') {
      throw new ConflictException(event.outcome
        ? 'Для жеребьёвки нужно хотя бы два участника.'
        : 'Результаты появятся после окончания регистрации.');
    }
    const code = readCode(fields(input).code);
    return transaction(this.database, () => {
      const match = this.database.prepare(`
        SELECT a.giver_id AS giverId, a.revealed_at AS revealedAt,
          p.name, p.wishes, p.gift_url AS giftUrl
        FROM participant giver
        JOIN assignment a ON a.giver_id = giver.id
        JOIN participant p ON p.id = a.recipient_id
        WHERE giver.code_hash = ?
      `).get(sha256(code));
      if (!match) throw new UnauthorizedException('Проверьте личный код.');
      const { giverId, revealedAt, ...recipient } = match;
      if (!reveal && revealedAt === null) return { recipient: null };
      if (reveal && revealedAt === null) {
        this.database.prepare('UPDATE assignment SET revealed_at = ? WHERE giver_id = ?')
          .run(Date.now(), giverId);
      }
      return { recipient };
    });
  }

  private authenticate(body: Record<string, unknown>): Participant {
    const code = readCode(body.code);
    const participant = this.database.prepare(
      'SELECT id, wishes, budget, gift_url AS giftUrl FROM participant WHERE code_hash = ?',
    ).get(sha256(code)) as unknown as Participant | undefined;
    if (!participant) throw new UnauthorizedException('Проверьте личный код.');
    return participant;
  }

  private readEvent() {
    return this.database.prepare(
      'SELECT closes_at, outcome, average_budget FROM event WHERE id = 1',
    ).get() as unknown as EventState;
  }

  private requireRegistration() {
    const event = this.readEvent();
    if (event.outcome || Date.now() >= event.closes_at) {
      throw new ConflictException('Регистрация уже закрыта.');
    }
  }

  private scheduleFinalization() {
    try {
      const event = this.finalizeIfDue();
      if (event.outcome) return;
      const remaining = Math.min(2_147_483_647, Math.max(1, event.closes_at - Date.now()));
      this.deadlineTimer = setTimeout(() => this.scheduleFinalization(), remaining).unref();
    } catch {
      this.logger.error('Draw finalization failed. Retrying in 5 seconds.');
      this.deadlineTimer = setTimeout(() => this.scheduleFinalization(), 5000).unref();
    }
  }

  private finalizeIfDue() {
    const current = this.readEvent();
    if (current.outcome || Date.now() < current.closes_at) return current;

    return transaction(this.database, () => {
      const event = this.readEvent();
      if (event.outcome) return event;
      const participants = this.database.prepare('SELECT id, budget FROM participant')
        .all() as unknown as Array<Pick<Participant, 'id' | 'budget'>>;
      const count = participants.length;
      const average = count
        ? Math.round(participants.reduce((sum, participant) => sum + participant.budget, 0) / count)
        : null;

      if (count >= 2) {
        for (let index = count - 1; index > 0; index--) {
          const swapIndex = randomInt(index + 1);
          [participants[index], participants[swapIndex]] = [participants[swapIndex], participants[index]];
        }
        const insert = this.database.prepare('INSERT INTO assignment (giver_id, recipient_id) VALUES (?, ?)');
        participants.forEach((participant, index) => {
          insert.run(participant.id, participants[(index + 1) % count].id);
        });
      }

      this.database.prepare('UPDATE event SET outcome = ?, average_budget = ? WHERE id = 1')
        .run(count >= 2 ? 'drawn' : 'insufficient', average);
      return this.readEvent();
    });
  }
}
