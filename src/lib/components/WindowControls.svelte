<script lang="ts">
	import { onMount } from 'svelte';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import MinusIcon from '@lucide/svelte/icons/minus';
	import SquareIcon from '@lucide/svelte/icons/square';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import XIcon from '@lucide/svelte/icons/x';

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
		'flex h-full w-12 items-center justify-center [&_svg]:size-4 text-ink-2 transition-[background-color,color] duration-(--dur-micro) hover:bg-hover hover:text-foreground focus-visible:bg-hover focus-visible:outline-none';
</script>

<div class="flex h-12 shrink-0 items-stretch" role="group" aria-label="Window">
	<button
		type="button"
		class={button}
		aria-label="Minimize"
		title="Minimize"
		onclick={() => win.minimize()}
	>
		<MinusIcon strokeWidth={1.5} />
	</button>
	<button
		type="button"
		class={button}
		aria-label={maximized ? 'Restore' : 'Maximize'}
		title={maximized ? 'Restore' : 'Maximize'}
		onclick={() => win.toggleMaximize()}
	>
		{#if maximized}<CopyIcon strokeWidth={1.5} class="-scale-x-100" />{:else}<SquareIcon
				strokeWidth={1.5}
				class="size-3.5!"
			/>{/if}
	</button>
	<button
		type="button"
		class="{button} hover:bg-[#c42b1c] hover:text-white focus-visible:bg-[#c42b1c] focus-visible:text-white"
		aria-label="Close"
		title="Close"
		onclick={() => win.close()}
	>
		<XIcon strokeWidth={1.5} />
	</button>
</div>
