import { describe, expect, it } from 'vitest';
import { availability, groupByMonth, plural, seatsText, slugify, timeRange } from '@/lib/format';

const open = { status: 'registration_open' as const, capacity_limit: 40, waitlist_enabled: true };

describe('availability and seat text (shared with the web client)', () => {
  it.each([
    [{ ...open, free_spots: 40 }, 'open', '40 мест из 40'],
    [{ ...open, free_spots: 4 }, 'few', '4 места из 40'],
    [{ ...open, free_spots: 1 }, 'few', '1 место из 40'],
    [{ ...open, free_spots: 0 }, 'waitlist', 'Мест нет — запись в лист ожидания'],
    [{ ...open, free_spots: 0, waitlist_enabled: false }, 'full', 'Мест нет'],
    [{ ...open, status: 'registration_closed' as const, free_spots: 10 }, 'closed', 'Регистрация закрыта'],
  ])('%o → %s', (event, state, text) => {
    expect(availability(event)).toBe(state);
    expect(seatsText(event)).toBe(text);
  });

  it('treats ≤ 10 % (at least 2) free seats as "few" — boundary', () => {
    expect(availability({ ...open, free_spots: 5 })).toBe('open');
    expect(availability({ ...open, free_spots: 4 })).toBe('few');
    expect(availability({ ...open, capacity_limit: 10, free_spots: 2 })).toBe('few');
    expect(availability({ ...open, capacity_limit: 10, free_spots: 3 })).toBe('open');
  });
});

describe('plural (Russian)', () => {
  it.each([
    [1, 'место'], [2, 'места'], [4, 'места'], [5, 'мест'], [11, 'мест'], [12, 'мест'], [14, 'мест'], [21, 'место'], [22, 'места'], [111, 'мест'],
  ])('%i → %s', (n, form) => {
    expect(plural(n, ['место', 'места', 'мест'])).toBe(form);
  });
});

describe('dates', () => {
  it('shows a short range within one day and a full range across days (Europe/Minsk)', () => {
    expect(timeRange('2027-03-04T16:00:00Z', '2027-03-04T19:30:00Z')).toBe('19:00–22:30');
    expect(timeRange('2026-12-05T09:00:00Z', '2026-12-06T15:00:00Z')).toMatch(/5 дек.*–.*6 дек/);
  });

  it('groups sorted events by month', () => {
    const groups = groupByMonth([{ start_time: '2027-01-22T15:00:00Z' }, { start_time: '2027-01-30T15:00:00Z' }, { start_time: '2027-02-18T10:00:00Z' }]);
    expect(groups.map((g) => [g.label, g.items.length])).toEqual([['Январь 2027', 2], ['Февраль 2027', 1]]);
  });
});

describe('slugify', () => {
  it('transliterates Cyrillic and keeps a URL-safe slug', () => {
    expect(slugify('Митап: ИИ и Web 2027!')).toBe('mitap-ii-i-web-2027');
    expect(slugify('  Щука — ёж ')).toBe('schuka-ezh');
    expect(slugify('x'.repeat(100))).toHaveLength(80);
  });
});
