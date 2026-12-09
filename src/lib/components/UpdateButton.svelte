<script lang="ts">
	import { onMount } from 'svelte';
	import { isTauri } from '@tauri-apps/api/core';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { updater } from '#lib/state/updater.svelte.js';

	onMount(() => {
		if (isTauri()) void updater.checkQuietly();
	});
</script>

{#if isTauri()}
	{#if updater.update && !updater.open}
		<button
			type="button"
			class="flex h-7 items-center gap-1.5 rounded-full border border-signal/40 bg-signal-soft px-2.5 text-xs font-medium text-foreground transition-[background-color,border-color] duration-(--dur-micro) hover:border-signal"
			aria-label="Install update {updater.update.version}"
			title="Version {updater.update.version} is available"
			onclick={() => (updater.open = true)}
		>
			<span class="size-1.5 rounded-full bg-signal" aria-hidden="true"></span>
			Update
		</button>
	{/if}
	<Dialog.Root bind:open={updater.open}>
		<Dialog.Content
			onInteractOutside={(event) => updater.busy && event.preventDefault()}
			onEscapeKeydown={(event) => updater.busy && event.preventDefault()}
			showCloseButton={!updater.busy}
		>
			<Dialog.Header>
				<Dialog.Title>Software update</Dialog.Title>
				<Dialog.Description>
					{#if updater.busy}
						{updater.installed
							? 'Restarting…'
							: updater.update
								? 'Installing update…'
								: 'Checking for updates…'}
					{:else if updater.installed}
						The update is installed. Restart pieg to finish updating.
					{:else if updater.update}
						Version {updater.update.version} is available. Installing it will restart pieg. Save any unsaved
						changes and finish running queries first.
					{:else}
						{updater.message || 'Could not check for updates.'}
					{/if}
				</Dialog.Description>
			</Dialog.Header>
			{#if updater.error}<p role="alert" class="text-sm text-bad">{updater.error}</p>{/if}
			{#if updater.update && !updater.busy}
				<Dialog.Footer>
					<Button variant="outline" onclick={() => (updater.open = false)}>Later</Button>
					<Button onclick={() => updater.install()}
						>{updater.installed ? 'Restart' : 'Install and restart'}</Button
					>
				</Dialog.Footer>
			{/if}
		</Dialog.Content>
	</Dialog.Root>
{/if}
