<script lang="ts">
	import HistoryIcon from '@lucide/svelte/icons/history';
	import SearchIcon from '@lucide/svelte/icons/search';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { toast } from 'svelte-sonner';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { formatCount, formatDuration } from '#lib/format.js';
	import { confirmation } from '#lib/state/confirm.svelte.js';
	import { connections } from '#lib/state/connections.svelte.js';
	import {
		formatAgo,
		history,
		searchHistory,
		type HistoryEntry
	} from '#lib/state/history.svelte.js';
	import { tabs } from '#lib/state/tabs.svelte.js';
	import SqlBlock from './SqlBlock.svelte';

	let query = $state('');
	let selected = $state(0);
	let list = $state<HTMLElement | null>(null);

	const MAX_SHOWN = 200;
	const results = $derived(searchHistory(history.entries, query, history.scope));
	const shown = $derived(results.slice(0, MAX_SHOWN));
	const scopeName = $derived(history.scope ? connections.get(history.scope)?.name : null);
	/** The active query tab, which "Use in tab" replaces the text of. */
	const activeQuery = $derived(tabs.active?.kind === 'query' ? tabs.active : null);

	$effect(() => {
		if (history.open) {
			query = '';
			selected = 0;
		}
	});

	$effect(() => {
		void query;
		void history.scope;
		selected = 0;
	});

	$effect(() => {
		list?.querySelector(`[data-index="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
	});

	function connectionName(id: string) {
		return connections.get(id)?.name ?? 'Deleted connection';
	}

	function openInNewTab(entry: HistoryEntry) {
		if (!connections.get(entry.connectionId)) {
			toast.error('That connection no longer exists');
			return;
		}
		tabs.openQuery(entry.connectionId, entry.database, entry.sql);
		history.open = false;
	}

	function useInTab(entry: HistoryEntry) {
		if (!activeQuery) return;
		activeQuery.sql = entry.sql;
		history.open = false;
	}

	async function copy(entry: HistoryEntry) {
		await navigator.clipboard.writeText(entry.sql);
		toast.success('Copied SQL');
	}

	async function clearAll() {
		const confirmed = await confirmation.ask({
			title: 'Clear query history?',
			description: `Removes all ${formatCount(history.entries.length)} saved queries. This cannot be undone.`,
			confirmLabel: 'Clear history',
			destructive: true
		});
		if (confirmed) history.clear();
	}

	function onKeydown(e: KeyboardEvent) {
		const entry = shown[selected];
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			selected = Math.min(selected + 1, shown.length - 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			selected = Math.max(selected - 1, 0);
		} else if (e.key === 'Enter' && entry) {
			e.preventDefault();
			if (e.altKey && activeQuery) useInTab(entry);
			else openInNewTab(entry);
		}
	}
</script>

<Dialog.Root bind:open={history.open}>
	<Dialog.Content class="flex h-[75vh] flex-col gap-3 sm:max-w-4xl">
		<Dialog.Header>
			<Dialog.Title class="flex items-center gap-2"
				><HistoryIcon class="size-4" /> Query history</Dialog.Title
			>
			<Dialog.Description>
				Enter opens a new tab{activeQuery
					? ', Alt+Enter replaces the text of the current tab'
					: ''}.
			</Dialog.Description>
		</Dialog.Header>

		<div class="flex items-center gap-2">
			<div class="relative min-w-0 flex-1">
				<SearchIcon
					class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<!-- svelte-ignore a11y_autofocus -->
				<input
					bind:value={query}
					autofocus
					placeholder="Search SQL or database"
					aria-label="Search history"
					spellcheck="false"
					autocomplete="off"
					class="h-8 w-full rounded-lg border bg-background pr-2 pl-8 text-[13px] focus:border-rule-2"
					onkeydown={onKeydown}
				/>
			</div>
			{#if history.scope}
				<button
					type="button"
					class="chip shrink-0 hover:bg-hover"
					title="Show every connection"
					onclick={() => (history.scope = null)}
				>
					Only {scopeName ?? 'this connection'} ✕
				</button>
			{/if}
		</div>

		<div
			bind:this={list}
			class="min-h-0 flex-1 overflow-y-auto rounded-lg border"
			role="listbox"
			aria-label="History"
		>
			{#each shown as entry, i (entry.id)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<div
					role="option"
					tabindex="-1"
					aria-selected={i === selected}
					data-index={i}
					class="group flex cursor-default flex-col gap-1 border-b px-3 py-2 last:border-b-0 {i ===
					selected
						? 'bg-hover'
						: 'hover:bg-hover/60'}"
					onclick={() => (selected = i)}
					ondblclick={() => openInNewTab(entry)}
				>
					<div class="flex items-center gap-2 text-xs text-muted-foreground">
						{#if entry.error}
							<CircleAlertIcon class="size-3.5 shrink-0 text-bad" />
						{/if}
						<span class="truncate">{connectionName(entry.connectionId)} · {entry.database}</span>
						<span class="shrink-0">{formatAgo(entry.at)}</span>
						{#if entry.error}
							<span class="truncate text-bad" title={entry.error}>{entry.error}</span>
						{:else}
							{#if entry.rows !== null}<span class="measured shrink-0"
									>{formatCount(entry.rows)} rows</span
								>{/if}
							{#if entry.elapsedMs !== null}<span class="measured shrink-0"
									>{formatDuration(entry.elapsedMs)}</span
								>{/if}
						{/if}
						<div
							class="ml-auto flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 {i ===
							selected
								? 'opacity-100'
								: ''}"
						>
							{#if activeQuery}
								<Button size="xs" variant="ghost" onclick={() => useInTab(entry)}>Use in tab</Button
								>
							{/if}
							<Button size="xs" variant="ghost" onclick={() => openInNewTab(entry)}>Open</Button>
							<Button
								size="icon-xs"
								variant="ghost"
								title="Copy SQL"
								aria-label="Copy SQL"
								onclick={() => copy(entry)}><CopyIcon /></Button
							>
							<Button
								size="icon-xs"
								variant="ghost"
								title="Remove from history"
								aria-label="Remove from history"
								onclick={() => history.remove(entry.id)}><Trash2Icon /></Button
							>
						</div>
					</div>
					<SqlBlock
						sql={entry.sql.length > 600 ? entry.sql.slice(0, 600) + '…' : entry.sql}
						class="line-clamp-3 font-mono text-xs whitespace-pre-wrap"
					/>
				</div>
			{:else}
				<div
					class="flex h-full flex-col items-center justify-center gap-2 p-8 text-center text-sm text-muted-foreground"
				>
					{#if history.entries.length === 0}
						<p>No queries yet. Everything you run in a query tab shows up here.</p>
					{:else}
						<p>Nothing matches{query ? ` “${query}”` : ''}{scopeName ? ` on ${scopeName}` : ''}.</p>
						{#if history.scope}
							<Button size="sm" variant="outline" onclick={() => (history.scope = null)}
								>Search every connection</Button
							>
						{/if}
					{/if}
				</div>
			{/each}
		</div>

		<div class="flex items-center gap-3 text-xs text-muted-foreground">
			<span>
				{formatCount(results.length)} of {formatCount(history.entries.length)}
				{#if results.length > MAX_SHOWN}· showing the newest {MAX_SHOWN}{/if}
			</span>
			<Button
				class="ml-auto"
				size="sm"
				variant="ghost"
				disabled={!history.entries.length}
				onclick={clearAll}
			>
				Clear history
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>
