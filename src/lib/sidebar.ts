import type { ConnectionConfig, Placement } from './api.js';

export interface FolderGroup {
	name: string;
	connections: ConnectionConfig[];
}

export interface SidebarLayout {
	folders: FolderGroup[];
	/** Connections without a folder, shown below the folders. */
	loose: ConnectionConfig[];
}

export type SortMode = 'manual' | 'name' | 'modified' | 'used';

export const SORT_MODES: { value: SortMode; label: string }[] = [
	{ value: 'manual', label: 'Custom order' },
	{ value: 'name', label: 'Name' },
	{ value: 'modified', label: 'Last modified' },
	{ value: 'used', label: 'Last used' }
];

export interface SortOptions {
	mode: SortMode;
	/** Last connect per connection id, in ms since the epoch. */
	lastUsed?: Record<string, number>;
}

const byName = (a: string, b: string) =>
	a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Sort for display. Ties and connections without a timestamp keep the custom order. */
export function sortConnections(list: ConnectionConfig[], sort: SortOptions): ConnectionConfig[] {
	const lastUsed = sort.lastUsed ?? {};
	switch (sort.mode) {
		case 'name':
			return list.toSorted((a, b) => byName(a.name, b.name));
		case 'modified':
			return list.toSorted((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
		case 'used':
			return list.toSorted((a, b) => (lastUsed[b.id] ?? 0) - (lastUsed[a.id] ?? 0));
		default:
			return list;
	}
}

function matches(c: ConnectionConfig, needle: string): boolean {
	return [c.name, c.host, c.database, c.user, c.ssh?.host ?? ''].some((v) =>
		v.toLowerCase().includes(needle)
	);
}

/**
 * Whether the filter picks a connection itself (its details or its folder's name),
 * rather than only objects inside it. Such a connection shows all its objects.
 */
export function connectionMatches(c: ConnectionConfig, filter: string): boolean {
	const needle = filter.trim().toLowerCase();
	return !needle || matches(c, needle) || !!c.folder?.toLowerCase().includes(needle);
}

/** Whether an object name passes the sidebar filter. */
export function objectMatches(name: string, filter: string): boolean {
	return name.toLowerCase().includes(filter.trim().toLowerCase());
}

/**
 * Group connections by folder. Folders come in `folderOrder` first, then any
 * others in order of appearance. Empty folders only show without a filter;
 * a filter that matches a folder's name shows the whole folder. Sorting by
 * name also sorts the folders; the other modes keep the folder order.
 * Connections in `keep` (the expanded ones) always show, so the filter can
 * search their tables.
 */
export function sidebarLayout(
	all: ConnectionConfig[],
	folderOrder: string[],
	filter = '',
	sort: SortOptions = { mode: 'manual' },
	keep: ReadonlySet<string> = new Set()
): SidebarLayout {
	const needle = filter.trim().toLowerCase();
	const shows = (c: ConnectionConfig) => keep.has(c.id) || matches(c, needle);
	const list = sortConnections(all, sort);
	const names = [...folderOrder];
	for (const c of list) {
		if (c.folder && !names.includes(c.folder)) names.push(c.folder);
	}
	if (sort.mode === 'name') names.sort(byName);
	const folders: FolderGroup[] = [];
	for (const name of names) {
		const inFolder = list.filter((c) => c.folder === name);
		const shown =
			!needle || name.toLowerCase().includes(needle) ? inFolder : inFolder.filter(shows);
		if (needle && shown.length === 0) continue;
		folders.push({ name, connections: shown });
	}
	const loose = list.filter((c) => !c.folder && (!needle || shows(c)));
	return { folders, loose };
}

function placements(list: ConnectionConfig[]): Placement[] {
	return list.map((c) => ({ id: c.id, folder: c.folder }));
}

/**
 * Move a connection into `folder` (null: top level), right before `beforeId`
 * or at the end. Returns null when nothing would change.
 */
export function moveConnection(
	list: ConnectionConfig[],
	id: string,
	folder: string | null,
	beforeId: string | null = null
): Placement[] | null {
	if (id === beforeId) return null;
	const moving = list.find((c) => c.id === id);
	if (!moving) return null;
	const rest = list.filter((c) => c.id !== id);
	const index = beforeId ? rest.findIndex((c) => c.id === beforeId) : -1;
	const moved = { ...moving, folder };
	if (index === -1) rest.push(moved);
	else rest.splice(index, 0, moved);
	const next = placements(rest);
	const same = next.every((p, i) => p.id === list[i].id && p.folder === list[i].folder);
	return same ? null : next;
}

/**
 * Move folder `name` right before `before` (null: to the end) in the full folder
 * order. Returns null when nothing would change.
 */
export function moveFolder(order: string[], name: string, before: string | null): string[] | null {
	if (name === before || !order.includes(name)) return null;
	const rest = order.filter((n) => n !== name);
	const index = before ? rest.indexOf(before) : -1;
	if (index === -1) rest.push(name);
	else rest.splice(index, 0, name);
	return rest.every((n, i) => n === order[i]) ? null : rest;
}

/** Rename a folder; `to: null` moves its connections to the top level. */
export function renameFolder(
	list: ConnectionConfig[],
	from: string,
	to: string | null
): Placement[] {
	return list.map((c) => ({ id: c.id, folder: c.folder === from ? to : c.folder }));
}

/** A libpq URL without the password, for pasting into other tools. */
export function connectionUrl(c: ConnectionConfig): string {
	const host = c.host.includes(':') ? `[${c.host}]` : c.host;
	const url = `postgresql://${encodeURIComponent(c.user)}@${host}:${c.port}/${encodeURIComponent(c.database)}`;
	const params: string[] = [];
	if (c.sslMode !== 'prefer') params.push(`sslmode=${c.sslMode}`);
	// libpq only reads the root certificate when it verifies the server.
	if (c.sslRootCert && (c.sslMode === 'verify-ca' || c.sslMode === 'verify-full'))
		params.push(`sslrootcert=${encodeURIComponent(c.sslRootCert)}`);
	return params.length ? `${url}?${params.join('&')}` : url;
}

/** A visible tree row as keyboard navigation sees it. */
export interface TreeItem {
	level: number;
	/** undefined for leaves */
	expanded?: boolean;
}

export type TreeMove = { focus: number } | { toggle: number } | null;

/**
 * What an arrow, Home or End key does on the row at `index`, following the
 * WAI-ARIA tree pattern: up and down walk the visible rows, right expands or
 * enters, left collapses or goes to the parent.
 */
export function treeKeyMove(items: TreeItem[], index: number, key: string): TreeMove {
	const item = items[index];
	if (!item) return null;
	switch (key) {
		case 'ArrowDown':
			return index + 1 < items.length ? { focus: index + 1 } : null;
		case 'ArrowUp':
			return index > 0 ? { focus: index - 1 } : null;
		case 'Home':
			return { focus: 0 };
		case 'End':
			return { focus: items.length - 1 };
		case 'ArrowRight':
			if (item.expanded === false) return { toggle: index };
			if (item.expanded && (items[index + 1]?.level ?? 0) > item.level) return { focus: index + 1 };
			return null;
		case 'ArrowLeft':
			if (item.expanded) return { toggle: index };
			for (let i = index - 1; i >= 0; i--) if (items[i].level < item.level) return { focus: i };
			return null;
		default:
			return null;
	}
}
