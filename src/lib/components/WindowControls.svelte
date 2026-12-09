<script lang="ts">
	import { onMount } from 'svelte';
	import { getCurrentWindow } from '@tauri-apps/api/window';

	// Windows only: the window has no native frame there (tauri.windows.conf.json),
	// so the top bar draws minimize, maximize and close in the Windows 11 layout.
	const win = getCurrentWindow();
	let maximized = $state(false);

	onMount(() => {
		let unlisten: (() => void) | undefined;
		let alive = true;
		const sync = async () => {
			maximized = await win.isMaximized();
		};
		void sync();
		void win.onResized(sync).then((stop) => {
			if (alive) unlisten = stop;
			else stop();
		});
		return () => {
			alive = false;
			unlisten?.();
		};
	});

	const button =
		'flex h-full w-[46px] items-center justify-center text-ink-2 transition-[background-color,color] duration-(--dur-micro) hover:bg-hover hover:text-foreground focus-visible:bg-hover focus-visible:outline-none';
</script>

<div class="flex h-full shrink-0 items-stretch" role="group" aria-label="Window">
	<button
		type="button"
		class={button}
		aria-label="Minimize"
		title="Minimize"
		onclick={() => win.minimize()}
	>
		<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"
			><path d="M0 5.5h10" stroke="currentColor" /></svg
		>
	</button>
	<button
		type="button"
		class={button}
		aria-label={maximized ? 'Restore' : 'Maximize'}
		title={maximized ? 'Restore' : 'Maximize'}
		onclick={() => win.toggleMaximize()}
	>
		{#if maximized}
			<svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
				<rect x="0.5" y="2.5" width="7" height="7" rx="1" stroke="currentColor" />
				<path
					d="M2.5 2.5V1.5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1"
					stroke="currentColor"
				/>
			</svg>
		{:else}
			<svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
				<rect x="0.5" y="0.5" width="9" height="9" rx="1" stroke="currentColor" />
			</svg>
		{/if}
	</button>
	<button
		type="button"
		class="{button} hover:bg-[#c42b1c] hover:text-white focus-visible:bg-[#c42b1c] focus-visible:text-white"
		aria-label="Close"
		title="Close"
		onclick={() => win.close()}
	>
		<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"
			><path d="M0.5 0.5l9 9M9.5 0.5l-9 9" stroke="currentColor" /></svg
		>
	</button>
</div>
