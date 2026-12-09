import { describe, expect, it } from 'vitest';
import { exportResult } from './result-export.js';

const columns = ['id', 'note', 'Select'];
const rows = [
	['1', 'plain', null],
	['2', 'has, comma and "quote"\nnew line', "it's \\ back"]
];

describe('exportResult', () => {
	it('writes CSV with quoting only where needed and empty nulls', () => {
		expect(exportResult('csv', columns, rows)).toBe(
			'id,note,Select\r\n1,plain,\r\n2,"has, comma and ""quote""\nnew line",it\'s \\ back\r\n'
		);
	});

	it('writes TSV and quotes values containing tabs', () => {
		expect(exportResult('tsv', ['a'], [['x\ty']])).toBe('a\r\n"x\ty"\r\n');
	});

	it('writes JSON objects keeping values as text', () => {
		expect(JSON.parse(exportResult('json', columns, rows))).toEqual([
			{ id: '1', note: 'plain', Select: null },
			{ id: '2', note: 'has, comma and "quote"\nnew line', Select: "it's \\ back" }
		]);
	});

	it('writes one INSERT per row with quoted names and safe literals', () => {
		expect(exportResult('sql', columns, rows, 'shop.orders')).toBe(
			"INSERT INTO shop.orders (id, note, \"Select\") VALUES ('1', 'plain', NULL);\n" +
				"INSERT INTO shop.orders (id, note, \"Select\") VALUES ('2', 'has, comma and \"quote\"\nnew line', E'it''s \\\\ back');\n"
		);
		expect(exportResult('sql', columns, [])).toBe('');
	});

	it('writes a Markdown table with escaped pipes and line breaks', () => {
		expect(exportResult('markdown', ['a', 'b'], [['x|y', 'one\ntwo']])).toBe(
			'| a | b |\n| --- | --- |\n| x\\|y | one<br>two |\n'
		);
	});
});
