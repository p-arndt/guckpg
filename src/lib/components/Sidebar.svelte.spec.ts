import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { connections, newConnection } from '#lib/state/connections.svelte.js';
import { sidebar } from '#lib/state/sidebar.svelte.js';

vi.mock('#lib/state/catalog.js', () => ({
	catalog: {
		databases: vi.fn().mockResolvedValue(['postgres']),
		schemas: vi.fn().mockResolvedValue([])
	}
}));
import Sidebar from './Sidebar.svelte';

describe('connected connections', () => {
	function setup(status: Record<string, 'connected'>) {
		connections.list = [
			{ ...newConnection(), id: 'one', name: 'Production', folder: 'Servers' },
			{ ...newConnection(), id: 'two', name: 'Development' }
		];
		connections.status = status;
		sidebar.folders = ['Servers'];
		sidebar.collapsed = [];
		sidebar.filter = '';
		sidebar.open = [];
		sidebar.nodes = {};
		render(Sidebar, { onEdit: vi.fn(), onDelete: vi.fn() });
	}

	it('stay in their folder, once', () => {
		setup({ two: 'connected' });
		const ids = screen
			.getAllByRole('treeitem')
			.map((node) => node.getAttribute('data-connection-id'))
			.filter(Boolean);
		expect(ids).toEqual(['one', 'two']);
		expect(screen.queryByText('Connected above')).toBeNull();
	});

	it('toggle on a single click, and once on a double-click', async () => {
		setup({ one: 'connected' });
		const row = screen.getByRole('treeitem', { name: 'Production' });
		await fireEvent.click(row, { detail: 1 });
		expect(sidebar.isOpen('one')).toBe(true);
		const database = await screen.findByRole('treeitem', { name: 'postgres' });
		expect(database.getAttribute('aria-expanded')).toBe('false');
		await fireEvent.click(database, { detail: 1 });
		await fireEvent.click(database, { detail: 2 });
		expect(database.getAttribute('aria-expanded')).toBe('true');

		await fireEvent.click(row, { detail: 1 });
		await fireEvent.click(row, { detail: 2 });
		await fireEvent.dblClick(row);
		expect(sidebar.isOpen('one')).toBe(false);
		await fireEvent.click(row, { detail: 0 });
		expect(sidebar.isOpen('one')).toBe(true);
	});

	it('does not connect an idle connection on a single click', async () => {
		const connect = vi.spyOn(connections, 'connect');
		setup({});
		await fireEvent.click(screen.getByRole('treeitem', { name: 'Production' }), { detail: 1 });
		expect(connect).not.toHaveBeenCalled();
		connect.mockRestore();
	});

	it('keeps expanded connections while filtering, and filters the others', async () => {
		setup({ one: 'connected' });
		await fireEvent.click(screen.getByRole('treeitem', { name: 'Production' }), { detail: 1 });
		await fireEvent.input(screen.getByRole('textbox', { name: 'Filter connections' }), {
			target: { value: 'nothing-like-it' }
		});
		expect(screen.getByRole('treeitem', { name: 'Production' })).toBeTruthy();
		expect(screen.queryByRole('treeitem', { name: 'Development' })).toBeNull();
	});
});

describe('dragging connections', () => {
	function setup() {
		connections.list = [
			{ ...newConnection(), id: 'one', name: 'Production', folder: 'Servers' },
			{ ...newConnection(), id: 'two', name: 'Development' }
		];
		connections.status = {};
		sidebar.folders = ['Servers'];
		sidebar.collapsed = [];
		sidebar.filter = '';
		sidebar.open = [];
		sidebar.sort = 'manual';
		const arrange = vi.spyOn(connections, 'arrange').mockResolvedValue();
		render(Sidebar, { onEdit: vi.fn(), onDelete: vi.fn() });
		return arrange;
	}

	it('adds no drop box while dragging and drops on empty space to leave the folder', async () => {
		const arrange = setup();
		const row = screen.getByRole('treeitem', { name: 'Production' });
		await fireEvent.dragStart(row);
		await tick();
		expect(screen.queryByText(/drop here/i)).toBeNull();

		const empty = document.querySelector('[data-root-drop]')!;
		await fireEvent.dragOver(empty);
		await fireEvent.drop(empty);
		expect(arrange).toHaveBeenCalledWith([
			{ id: 'two', folder: null },
			{ id: 'one', folder: null }
		]);
		arrange.mockRestore();
	});

	it('switches a sorted list to the custom order when dropping onto a connection', async () => {
		const arrange = setup();
		sidebar.sort = 'name';
		await tick();
		await fireEvent.dragStart(screen.getByRole('treeitem', { name: 'Development' }));
		const target = screen.getByRole('treeitem', { name: 'Production' });
		await fireEvent.dragOver(target);
		await fireEvent.drop(target);
		expect(arrange).toHaveBeenCalledWith([
			{ id: 'two', folder: 'Servers' },
			{ id: 'one', folder: 'Servers' }
		]);
		expect(sidebar.sort).toBe('manual');
		arrange.mockRestore();
	});

	it('reorders folders by dragging one onto another', async () => {
		connections.list = [
			{ ...newConnection(), id: 'one', name: 'Production', folder: 'Servers' },
			{ ...newConnection(), id: 'two', name: 'Development', folder: 'Local' }
		];
		connections.status = {};
		sidebar.folders = ['Servers', 'Local'];
		sidebar.collapsed = [];
		sidebar.filter = '';
		sidebar.sort = 'manual';
		render(Sidebar, { onEdit: vi.fn(), onDelete: vi.fn() });
		await fireEvent.dragStart(screen.getByRole('treeitem', { name: /^Local/ }));
		const target = screen.getByRole('treeitem', { name: /^Servers/ });
		await fireEvent.dragOver(target);
		await fireEvent.drop(target);
		expect(sidebar.folders).toEqual(['Local', 'Servers']);
	});
});
