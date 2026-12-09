import { describe, expect, it } from 'vitest';
import { formatAgo, HISTORY_LIMIT, QueryHistory, searchHistory } from './history.svelte';
import { memoryStorage } from './test-storage';

const run = (sql: string, connectionId = 'one', database = 'shop') => ({
	sql,
	connectionId,
	database,
	elapsedMs: 3,
	rows: 1,
	error: null
});

describe('QueryHistory', () => {
	it('keeps runs newest first and persists them', () => {
		const storage = memoryStorage();
		const a = new QueryHistory(storage);
		a.add(run('select 1'), 1);
		a.add(run('  select 2  '), 2);
		const b = new QueryHistory(storage);
		expect(b.entries.map((e) => e.sql)).toEqual(['select 2', 'select 1']);
	});

	it('moves a repeated run to the top instead of repeating it', () => {
		const h = new QueryHistory(memoryStorage());
		h.add(run('select 1'), 1);
		h.add(run('select 2'), 2);
		h.add(run('select 1'), 3);
		h.add(run('select 1', 'two'), 4);
		expect(h.entries.map((e) => `${e.connectionId}:${e.sql}`)).toEqual([
			'two:select 1',
			'one:select 1',
			'one:select 2'
		]);
	});

	it('skips empty text, caps the length and removes entries', () => {
		const h = new QueryHistory(memoryStorage());
		h.add(run('   '));
		expect(h.entries).toEqual([]);
		for (let i = 0; i < HISTORY_LIMIT + 5; i++) h.add(run(`select ${i}`), i);
		expect(h.entries).toHaveLength(HISTORY_LIMIT);
		expect(h.entries[0].sql).toBe(`select ${HISTORY_LIMIT + 4}`);
		h.remove(h.entries[0].id);
		expect(h.entries[0].sql).toBe(`select ${HISTORY_LIMIT + 3}`);
		h.clear();
		expect(h.entries).toEqual([]);
	});

	it('ignores corrupt storage', () => {
		const storage = memoryStorage();
		storage.setItem('guckpg.history', '{nope');
		expect(new QueryHistory(storage).entries).toEqual([]);
	});
});

describe('searchHistory', () => {
	it('matches every word and filters by connection', () => {
		const h = new QueryHistory(memoryStorage());
		h.add(run('SELECT * FROM orders WHERE total > 10'));
		h.add(run('select * from customers', 'two', 'crm'));
		expect(searchHistory(h.entries, 'orders total').map((e) => e.sql)).toHaveLength(1);
		expect(searchHistory(h.entries, 'crm')).toHaveLength(1);
		expect(searchHistory(h.entries, '', 'one')).toHaveLength(1);
		expect(searchHistory(h.entries, 'from')).toHaveLength(2);
	});
});

describe('formatAgo', () => {
	it('reads naturally', () => {
		const now = 10 * 86_400_000;
		expect(formatAgo(now - 5_000, now)).toBe('just now');
		expect(formatAgo(now - 5 * 60_000, now)).toBe('5 min ago');
		expect(formatAgo(now - 3 * 3_600_000, now)).toBe('3 h ago');
		expect(formatAgo(now - 30 * 3_600_000, now)).toBe('yesterday');
	});
});
