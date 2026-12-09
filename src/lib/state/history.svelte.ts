/**
 * Every query run from a query tab, newest first, kept in localStorage.
 * Failed runs are kept too: the statement you just got wrong is often the one
 * you want back.
 */

export interface HistoryEntry {
	id: string;
	sql: string;
	connectionId: string;
	database: string;
	/** When it ran, ms since the epoch. */
	at: number;
	elapsedMs: number | null;
	/** Rows of the last result, or rows affected; null on failure. */
	rows: number | null;
	error: string | null;
}

export type NewHistoryEntry = Omit<HistoryEntry, 'id' | 'at'>;

const STORAGE_KEY = 'guckpg.history';
/** Enough for weeks of work, small enough for localStorage. */
export const HISTORY_LIMIT = 500;
/** Huge scripts (dumps pasted into the editor) are not worth keeping. */
const MAX_SQL_LENGTH = 50_000;

let nextId = 0;
const newId = () => `${Date.now().toString(36)}-${(nextId++).toString(36)}`;

export class QueryHistory {
	entries = $state<HistoryEntry[]>([]);
	/** Whether the history dialog is open, and the connection it starts filtered to. */
	open = $state(false);
	scope = $state<string | null>(null);

	constructor(private storage: Storage | null) {
		try {
			const saved: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]');
			if (Array.isArray(saved))
				this.entries = saved.filter(
					(e): e is HistoryEntry =>
						!!e && typeof e.sql === 'string' && typeof e.connectionId === 'string'
				);
		} catch {
			// Corrupt history only costs the history.
		}
	}

	private save() {
		try {
			this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.entries));
		} catch {
			// Storage full: drop the older half and keep going.
			this.entries = this.entries.slice(0, Math.floor(this.entries.length / 2));
			this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.entries));
		}
	}

	/** Record a run. Running the same text again moves it to the top instead of repeating it. */
	add(entry: NewHistoryEntry, at = Date.now()) {
		const sql = entry.sql.trim();
		if (!sql || sql.length > MAX_SQL_LENGTH) return;
		const same = (e: HistoryEntry) =>
			e.sql === sql && e.connectionId === entry.connectionId && e.database === entry.database;
		const rest = this.entries.filter((e) => !same(e));
		this.entries = [{ ...entry, sql, id: newId(), at }, ...rest].slice(0, HISTORY_LIMIT);
		this.save();
	}

	remove(id: string) {
		this.entries = this.entries.filter((e) => e.id !== id);
		this.save();
	}

	clear() {
		this.entries = [];
		this.save();
	}

	show(scope: string | null = null) {
		this.scope = scope;
		this.open = true;
	}
}

/** Entries containing every word of `query`, optionally only for one connection. */
export function searchHistory(
	entries: HistoryEntry[],
	query: string,
	connectionId: string | null = null
): HistoryEntry[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	return entries.filter(
		(e) =>
			(!connectionId || e.connectionId === connectionId) &&
			words.every((w) => e.sql.toLowerCase().includes(w) || e.database.toLowerCase().includes(w))
	);
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'short',
	year: 'numeric'
});

/** `just now`, `5 min ago`, `3 h ago`, `yesterday`, then a date. */
export function formatAgo(at: number, now = Date.now()): string {
	const s = Math.max(0, Math.round((now - at) / 1000));
	if (s < 45) return 'just now';
	if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
	if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
	if (s < 2 * 86_400) return 'yesterday';
	return dateFormat.format(at);
}

export const history = new QueryHistory(typeof window === 'undefined' ? null : window.localStorage);
