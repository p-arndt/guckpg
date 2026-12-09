import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import UpdateButton from './UpdateButton.svelte';
import UpdateCheck from './UpdateCheck.svelte';
import { updater } from '#lib/state/updater.svelte.js';

const { check, relaunch, downloadAndInstall, info } = vi.hoisted(() => ({
	check: vi.fn(),
	relaunch: vi.fn(),
	downloadAndInstall: vi.fn(),
	info: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: { info } }));
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, invoke: vi.fn() }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check }));
vi.mock('@tauri-apps/plugin-process', () => ({ relaunch }));

beforeEach(() => {
	vi.resetAllMocks();
	updater.open = false;
	updater.update = null;
	updater.installed = false;
	updater.error = '';
});

describe('updates', () => {
	it('shows nothing in the bar while the app is up to date', async () => {
		check.mockResolvedValue(null);
		render(UpdateButton);
		await waitFor(() => expect(check).toHaveBeenCalledOnce());
		expect(screen.queryByRole('button', { name: /Install update/ })).toBeNull();
	});

	it('reports a manual check that finds nothing', async () => {
		check.mockResolvedValue(null);
		render(UpdateButton);
		await updater.checkForUpdates();
		expect(await screen.findByText('You are up to date.')).toBeTruthy();
	});

	it('offers a found update and installs only after confirmation', async () => {
		check.mockResolvedValue({ version: '1.2.3', downloadAndInstall });
		downloadAndInstall.mockResolvedValue(undefined);
		relaunch.mockResolvedValue(undefined);
		render(UpdateButton);
		await fireEvent.click(await screen.findByRole('button', { name: 'Install update 1.2.3' }));
		expect(
			await screen.findByText(/Version 1.2.3 is available. Installing it will restart pieg/)
		).toBeTruthy();
		expect(downloadAndInstall).not.toHaveBeenCalled();
		await fireEvent.click(screen.getByRole('button', { name: 'Install and restart' }));
		await waitFor(() => expect(relaunch).toHaveBeenCalledOnce());
	});

	it('stays quiet when the background check fails', async () => {
		check.mockRejectedValue(new Error('Network unavailable'));
		render(UpdateButton);
		await waitFor(() => expect(check).toHaveBeenCalledOnce());
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it('shows manual check errors and retries a failed restart without reinstalling', async () => {
		check.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('Network unavailable'));
		render(UpdateButton);
		await updater.checkForUpdates();
		expect((await screen.findByRole('alert')).textContent).toContain('Network unavailable');
		await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
		check.mockResolvedValue({ version: '1.2.3', downloadAndInstall });
		downloadAndInstall.mockResolvedValue(undefined);
		relaunch.mockRejectedValueOnce(new Error('Restart failed')).mockResolvedValueOnce(undefined);
		await updater.checkForUpdates();
		await fireEvent.click(await screen.findByRole('button', { name: 'Install and restart' }));
		expect((await screen.findByRole('alert')).textContent).toContain('Restart failed');
		await fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
		await waitFor(() => expect(relaunch).toHaveBeenCalledTimes(2));
		expect(downloadAndInstall).toHaveBeenCalledOnce();
	});

	it('announces a found version once, however often it checks', async () => {
		check.mockResolvedValue({ version: '2.0.0', downloadAndInstall });
		render(UpdateButton);
		await screen.findByRole('button', { name: 'Install update 2.0.0' });
		await updater.checkQuietly();
		expect(info).toHaveBeenCalledOnce();
		expect(info.mock.calls[0][0]).toBe('pieg 2.0.0 is available');
	});

	it('checks from the sidebar button and reports the result', async () => {
		check.mockResolvedValue(null);
		render(UpdateButton);
		render(UpdateCheck);
		await waitFor(() => expect(check).toHaveBeenCalledOnce());
		await fireEvent.click(screen.getByRole('button', { name: 'Updates' }));
		expect(await screen.findByText('You are up to date.')).toBeTruthy();
	});
});
