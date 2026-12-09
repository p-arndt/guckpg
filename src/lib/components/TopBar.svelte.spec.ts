import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import TopBarTestWrapper from './TopBarTestWrapper.svelte';

describe('sidebar toggle', () => {
	it('exposes the sidebar state and calls the toggle action', async () => {
		const onToggleSidebar = vi.fn();
		const view = render(TopBarTestWrapper, {
			sidebarOpen: true,
			onToggleSidebar
		});
		expect(screen.getByText('pieg')).toBeTruthy();
		const toggle = screen.getByRole('button', { name: 'Hide sidebar' });
		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		await fireEvent.click(toggle);
		expect(onToggleSidebar).toHaveBeenCalledOnce();
		await view.rerender({ sidebarOpen: false });
		expect(screen.getByRole('button', { name: 'Show sidebar' }).getAttribute('aria-expanded')).toBe(
			'false'
		);
	});
});

describe('ai toggle', () => {
	it('mirrors the sidebar toggle on the right', () => {
		render(TopBarTestWrapper, { sidebarOpen: true, onToggleSidebar: vi.fn() });
		const toggle = screen.getByRole('button', { name: 'Show AI assistant' });
		expect(toggle.getAttribute('aria-controls')).toBe('ai');
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
	});
});
