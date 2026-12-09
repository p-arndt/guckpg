<script lang="ts">
	import { isTauri } from '@tauri-apps/api/core';
	import ArrowDownToLineIcon from '@lucide/svelte/icons/arrow-down-to-line';
	import { Button } from '#lib/components/ui/button/index.js';
	import { updater } from '#lib/state/updater.svelte.js';
</script>

<!-- Always there, so checking does not depend on the command palette. -->
{#if isTauri()}
	<Button
		variant="ghost"
		size="sm"
		class="relative text-ink-2"
		title={updater.update ? `Version ${updater.update.version} is available` : 'Check for updates'}
		disabled={updater.busy}
		onclick={() => (updater.update ? (updater.open = true) : updater.checkForUpdates())}
	>
		<ArrowDownToLineIcon />
		{updater.update ? 'Update' : 'Updates'}
		{#if updater.update}
			<span class="absolute top-1 right-1 size-1.5 rounded-full bg-signal" aria-hidden="true"
			></span>
		{/if}
	</Button>
{/if}
