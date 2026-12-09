<script lang="ts">
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import SquareTerminalIcon from '@lucide/svelte/icons/square-terminal';
	import * as ContextMenu from '#lib/components/ui/context-menu/index.js';
	import { errorMessage } from '#lib/api.js';
	import { Resource } from '#lib/resource.svelte.js';
	import { catalog } from '#lib/state/catalog.js';
	import { connections } from '#lib/state/connections.svelte.js';
	import { nodeKey, sidebar } from '#lib/state/sidebar.svelte.js';
	import { tabs } from '#lib/state/tabs.svelte.js';
	import { tools } from '#lib/state/tools.svelte.js';
	import TreeRow from './TreeRow.svelte';
	import TreeAction from './TreeAction.svelte';
	import SchemaNode from './SchemaNode.svelte';

	interface Props {
		connectionId: string;
		database: string;
		depth: number;
		/** Sidebar filter for object names, passed to the schemas. */
		filter?: string;
	}

	let { connectionId, database, depth, filter = '' }: Props = $props();

	const key = $derived(nodeKey(connectionId, database));
	const expanded = $derived(sidebar.isExpanded(key));
	const active = $derived(
		tabs.active?.connectionId === connectionId && tabs.active.database === database
	);
	let showSystem = $state(false);

	let fresh = false;
	const schemas = new Resource(() => catalog.schemas(connectionId, database, showSystem, fresh));
	const error = $derived(schemas.failed ? errorMessage(schemas.error) : null);

	function load(reload = false) {
		fresh = reload;
		void schemas.load();
	}

	$effect(() => {
		void connections.revision[connectionId];
		void showSystem;
		if (expanded) load();
	});
</script>

<ContextMenu.Root>
	<ContextMenu.Trigger>
		{#snippet child({ props })}
			<TreeRow
				{...props}
				{depth}
				{expanded}
				active={active ? 'path' : false}
				loading={schemas.loading}
				label={database}
				data-tree-key={key}
				onclick={(e) => {
					// A double-click toggles once.
					if (e.detail <= 1) sidebar.setExpanded(key, !expanded);
				}}
			>
				{#snippet icon()}<DatabaseIcon class="size-3.5" />{/snippet}
				{#snippet actions()}
					<TreeAction
						label="New query in {database}"
						onclick={() => tabs.openQuery(connectionId, database)}
						><SquareTerminalIcon /></TreeAction
					>
				{/snippet}
			</TreeRow>
		{/snippet}
	</ContextMenu.Trigger>
	<ContextMenu.Content class="w-52">
		<ContextMenu.Item onSelect={() => tabs.openQuery(connectionId, database)}>
			New query
		</ContextMenu.Item>
		<ContextMenu.Item onSelect={() => tools.open('sessions', connectionId, database)}>
			Sessions…
		</ContextMenu.Item>
		<ContextMenu.Item onSelect={() => tools.open('backup', connectionId, database)}>
			Backup and restore…
		</ContextMenu.Item>
		<ContextMenu.Item onSelect={() => tools.open('compare', connectionId, database)}>
			Compare schemas…
		</ContextMenu.Item>
		<ContextMenu.Separator />
		<ContextMenu.Item onSelect={() => load(true)}>Refresh</ContextMenu.Item>
		<ContextMenu.CheckboxItem bind:checked={showSystem}
			>Show system schemas</ContextMenu.CheckboxItem
		>
	</ContextMenu.Content>
</ContextMenu.Root>

{#if expanded}
	{#if error}
		<p
			class="py-1 pr-2 text-xs break-words text-destructive"
			style:padding-left="{(depth + 1) * 10 + 22}px"
		>
			{error}
		</p>
	{/if}
	{#each schemas.data ?? [] as schema (schema)}
		<SchemaNode
			{connectionId}
			{database}
			{schema}
			depth={depth + 1}
			initiallyExpanded={schema === 'public'}
			{filter}
		/>
	{/each}
{/if}
