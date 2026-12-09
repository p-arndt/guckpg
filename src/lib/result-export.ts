/**
 * Turn a query result into text for a file or the clipboard. Values arrive as
 * Postgres text (or null) and are written without guessing types: JSON keeps
 * every value a string, so a bigint or numeric never loses precision.
 */
import { ident, literal } from './sql-quote.js';

export type ExportFormat = 'csv' | 'tsv' | 'json' | 'sql' | 'markdown';

export const EXPORT_FORMATS: { value: ExportFormat; label: string; extension: string }[] = [
	{ value: 'csv', label: 'CSV', extension: 'csv' },
	{ value: 'tsv', label: 'TSV', extension: 'tsv' },
	{ value: 'json', label: 'JSON', extension: 'json' },
	{ value: 'sql', label: 'SQL INSERT', extension: 'sql' },
	{ value: 'markdown', label: 'Markdown table', extension: 'md' }
];

type Row = (string | null)[];

function delimited(columns: string[], rows: Row[], separator: string): string {
	const cell = (v: string | null) => {
		if (v === null) return '';
		return /["\r\n]/.test(v) || v.includes(separator) ? `"${v.replaceAll('"', '""')}"` : v;
	};
	const lines = [columns, ...rows].map((row) => row.map(cell).join(separator));
	return lines.join('\r\n') + '\r\n';
}

function json(columns: string[], rows: Row[]): string {
	const objects = rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
	return JSON.stringify(objects, null, 2) + '\n';
}

const sqlValue = (v: string | null) => (v === null ? 'NULL' : literal(v));

/** One INSERT per row into `table` (already qualified and quoted). */
function inserts(table: string, columns: string[], rows: Row[]): string {
	if (!rows.length) return '';
	const names = columns.map(ident).join(', ');
	return rows
		.map((row) => `INSERT INTO ${table} (${names}) VALUES (${row.map(sqlValue).join(', ')});\n`)
		.join('');
}

function markdown(columns: string[], rows: Row[]): string {
	const cell = (v: string | null) =>
		v === null ? '' : v.replaceAll('|', '\\|').replace(/\r?\n/g, '<br>');
	const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
	return (
		[
			line(columns.map(cell)),
			line(columns.map(() => '---')),
			...rows.map((r) => line(r.map(cell)))
		].join('\n') + '\n'
	);
}

/**
 * The result as text. `table` names the INSERT target; without a source table
 * the caller passes a placeholder the user replaces.
 */
export function exportResult(
	format: ExportFormat,
	columns: string[],
	rows: Row[],
	table = 'my_table'
): string {
	switch (format) {
		case 'csv':
			return delimited(columns, rows, ',');
		case 'tsv':
			return delimited(columns, rows, '\t');
		case 'json':
			return json(columns, rows);
		case 'sql':
			return inserts(table, columns, rows);
		case 'markdown':
			return markdown(columns, rows);
	}
}
