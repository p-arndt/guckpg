/**
 * App updates. A quiet check runs at start and every few hours; a found version
 * shows a chip in the title bar and a toast once. A manual check (sidebar footer,
 * command palette) opens the dialog and reports every outcome.
 */
import { check, type Update } from '@tauri-apps/plugin-updater';
import { toast } from 'svelte-sonner';
import { relaunch } from '@tauri-apps/plugin-process';
import { errorMessage } from '#lib/api.js';

class Updater {
	open = $state(false);
	busy = $state(false);
	update = $state<Update | null>(null);
	message = $state('');
	installed = $state(false);
	error = $state('');
	/** Versions already announced by a toast, so a re-check does not repeat it. */
	#announced = new Set<string>();

	/** Check and show the result, whatever it is. */
	async checkForUpdates() {
		this.open = true;
		this.busy = true;
		this.update = null;
		this.installed = false;
		this.message = '';
		this.error = '';
		try {
			this.update = await check();
			if (!this.update) this.message = 'You are up to date.';
		} catch (e) {
			this.error = errorMessage(e);
		} finally {
			this.busy = false;
		}
	}

	/** Check without a dialog; offline or failing servers stay silent. */
	async checkQuietly() {
		try {
			const update = await check();
			if (!update || this.open) return;
			this.update = update;
			this.#announce(update.version);
		} catch {
			// The manual check reports errors; a background one should not nag.
		}
	}

	#announce(version: string) {
		if (this.#announced.has(version)) return;
		this.#announced.add(version);
		toast.info(`pieg ${version} is available`, {
			description: 'Install it now or later from the title bar.',
			duration: 20_000,
			action: { label: 'Install', onClick: () => (this.open = true) }
		});
	}

	async install() {
		if (!this.update || this.busy) return;
		this.busy = true;
		this.error = '';
		try {
			if (!this.installed) {
				await this.update.downloadAndInstall();
				this.installed = true;
			}
			await relaunch();
		} catch (e) {
			this.error = errorMessage(e);
			this.busy = false;
		}
	}
}

export const updater = new Updater();
