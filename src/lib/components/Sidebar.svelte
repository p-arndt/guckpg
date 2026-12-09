<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import FolderPlusIcon from '@lucide/svelte/icons/folder-plus';
	import ArrowUpDownIcon from '@lucide/svelte/icons/arrow-up-down';
	import SearchIcon from '@lucide/svelte/icons/search';
	import XIcon from '@lucide/svelte/icons/x';
	import LocateFixedIcon from '@lucide/svelte/icons/locate-fixed';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import FileInputIcon from '@lucide/svelte/icons/file-input';
	import ChevronsDownUpIcon from '@lucide/svelte/icons/chevrons-down-up';
	import { tick } from 'svelte';
	import { shortcut } from '#lib/shortcut.js';
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { errorMessage, type ConnectionConfig, type Placement } from '#lib/api.js';
	import {
		connectionMatches,
		moveConnection,
		moveFolder,
		renameFolder,
		sortConnections,
		SORT_MODES,
		sidebarLayout,
		treeKeyMove,
		type SortMode
	} from '#lib/sidebar.js';
	import { connections } from '#lib/state/connections.svelte.js';
	import { prompt } from '#lib/state/prompt.svelte.js';
	import { nodeKey, sidebar } from '#lib/state/sidebar.svelte.js';
	import { tabs } from '#lib/state/tabs.svelte.js';
	import ConnectionNode from './tree/ConnectionNode.svelte';
	import FolderNode from './tree/FolderNode.svelte';
	import NavicatImport from './NavicatImport.svelte';

	interface Props {
		onEdit: (c: ConnectionConfig | null) => void;
		onDelete: (c: ConnectionConfig) => void;
	}

	let { onEdit, onDelete }: Props = $props();

	let filterInput = $state<HTMLInputElement | null>(null);
	let tree = $state<HTMLElement | null>(null);
	let importOpen = $state(false);
	let rootDrop = $state(false);

	const sort = $derived({ mode: sidebar.sort, lastUsed: sidebar.lastUsed });
	const manual = $derived(sidebar.sort === 'manual');
	/** Expanded connections stay while filtering: the filter then searches their tables. */
	const expanded = $derived(
		new Set(sidebar.open.filter((id) => connections.status[id] === 'connected'))
	);
	const layout = $derived(
		sidebarLayout(connections.list, sidebar.folders, sidebar.filter, sort, expanded)
	);
	const folderNames = $derived(
		sidebarLayout(connections.list, sidebar.folders).folders.map((f) => f.name)
	);
	const filtering = $derived(sidebar.filter.trim() !== '');
	const canReveal = $derived(
		!!tabs.active && connections.status[tabs.active.connectionId] === 'connected'
	);

	export function focusFilter() {
		filterInput?.focus();
		filterInput?.select();
	}

	/** A row that renders after its parent loads: wait for it, up to a few seconds. */
	async function findRow(key: string): Promise<HTMLElement | null> {
		for (let i = 0; i < 60; i++) {
			await tick();
			const row = [...(tree?.querySelectorAll<HTMLElement>('[data-tree-key]') ?? [])].find(
				(el) => el.dataset.treeKey === key
			);
			if (row) return row;
			await new Promise((r) => setTimeout(r, 50));
		}
		return null;
	}

	/** Expand the tree down to what the active tab shows, then scroll to it. */
	export async function revealActive() {
		const tab = tabs.active;
		const connection = tab && connections.get(tab.connectionId);
		if (!tab || !connection) return;
		if (connections.status[connection.id] !== 'connected') {
			toast.info(`${connection.name} is not connected`);
			return;
		}
		sidebar.filter = '';
		if (connection.folder && sidebar.isCollapsed(connection.folder))
			sidebar.toggle(connection.folder);
		sidebar.setOpen(connection.id, true);
		sidebar.setExpanded(nodeKey(connection.id, tab.database), true);
		const path = [tab.database];
		if (tab.kind === 'table' || tab.kind === 'diagram') {
			sidebar.setExpanded(nodeKey(connection.id, tab.database, tab.schema), true);
			path.push(tab.schema);
			if (tab.kind === 'table') path.push(tab.table);
		}
		const row = await findRow(nodeKey(connection.id, ...path));
		row?.scrollIntoView({ block: 'nearest' });
		row?.focus({ preventScroll: true });
	}

	async function arrange(placements: Placement[] | null) {
		if (!placements) return;
		try {
			await connections.arrange(placements);
		} catch (e) {
			toast.error(errorMessage(e));
		}
	}

	/**
	 * Place a connection. Dropping onto another connection in a sorted list means
	 * "put it here": keep what the user sees as the new custom order, then move it.
	 */
	function move(id: string, folder: string | null, beforeId: string | null) {
		if (manual || !beforeId) {
			void arrange(moveConnection(connections.list, id, folder, beforeId));
			return;
		}
		const shown = sortConnections(connections.list, sort);
		const placements = moveConnection(shown, id, folder, beforeId);
		if (!placements) return;
		sidebar.setSort('manual');
		toast.info('Switched to custom order');
		void arrange(placements);
	}

	/** Folders keep a custom order unless the list is sorted by name. */
	const foldersSorted = $derived(sidebar.sort === 'name');

	function placeFolder(name: string, before: string | null) {
		const order = moveFolder(folderNames, name, before);
		if (order) sidebar.setFolderOrder(order);
	}

	function shiftFolder(name: string, delta: -1 | 1) {
		const index = folderNames.indexOf(name);
		// Down by one: before the folder two places below (or to the end).
		const before = delta === -1 ? folderNames[index - 1] : (folderNames[index + 2] ?? null);
		placeFolder(name, before);
	}

	function sortFoldersByName() {
		sidebar.setFolderOrder(
			folderNames.toSorted((a, b) =>
				a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
			)
		);
	}

	async function duplicate(c: ConnectionConfig) {
		try {
			const copy = await connections.duplicate(c.id);
			toast.success(`Created “${copy.name}”`, {
				action: { label: 'Edit', onClick: () => onEdit(copy) }
			});
		} catch (e) {
			toast.error(errorMessage(e));
		}
	}

	async function askFolderName(title: string, initial = ''): Promise<string | null> {
		const name = await prompt.ask({ title, label: 'Folder name', initial, confirmLabel: 'Save' });
		if (!name || name === initial) return null;
		if (folderNames.includes(name)) {
			toast.error(`A folder named “${name}” already exists`);
			return null;
		}
		return name;
	}

	async function newFolder(c?: ConnectionConfig) {
		const name = await askFolderName('New folder');
		if (!name) return;
		sidebar.addFolder(name);
		if (c) move(c.id, name, null);
	}

	async function rename(from: string) {
		const to = await askFolderName('Rename folder', from);
		if (!to) return;
		sidebar.renameFolder(from, to);
		await arrange(renameFolder(connections.list, from, to));
	}

	async function remove(name: string) {
		sidebar.removeFolder(name);
		await arrange(renameFolder(connections.list, name, null));
	}

	/** Arrow keys move between the rows the tree shows; rows know their level and state. */
	function onTreeKeydown(e: KeyboardEvent & { currentTarget: HTMLElement }) {
		const target = e.target as HTMLElement;
		if (target.getAttribute('role') !== 'treeitem') return;
		const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]')];
		const items = rows.map((row) => ({
			level: Number(row.getAttribute('aria-level')),
			expanded: row.hasAttribute('aria-expanded')
				? row.getAttribute('aria-expanded') === 'true'
				: undefined
		}));
		const move = treeKeyMove(items, rows.indexOf(target), e.key);
		if (!move) return;
		e.preventDefault();
		if ('focus' in move) rows[move.focus].focus();
		else rows[move.toggle].click();
	}

	/** Empty space in the tree takes a connection out of its folder. */
	function isEmptySpace(e: DragEvent & { currentTarget: HTMLElement }): boolean {
		const target = e.target as HTMLElement;
		return target === e.currentTarget || target.hasAttribute('data-root-drop');
	}

	function onRootDragOver(e: DragEvent & { currentTarget: HTMLElement }) {
		if (!(sidebar.dragging || sidebar.draggingFolder) || !isEmptySpace(e)) return;
		e.preventDefault();
		rootDrop = true;
	}

	function onRootDrop(e: DragEvent & { currentTarget: HTMLElement }) {
		if (!isEmptySpace(e)) return;
		e.preventDefault();
		rootDrop = false;
		const id = sidebar.dragging;
		const folder = sidebar.draggingFolder;
		sidebar.dragging = null;
		sidebar.draggingFolder = null;
		if (id) move(id, null, null);
		else if (folder && !foldersSorted) placeFolder(folder, null);
	}
</script>

{#snippet connectionNode(connection: ConnectionConfig, depth: number)}
	<ConnectionNode
		{connection}
		{depth}
		reorderable
		folders={folderNames}
		{onEdit}
		{onDelete}
		onDuplicate={duplicate}
		onMove={move}
		onNewFolder={newFolder}
		objectFilter={connectionMatches(connection, sidebar.filter) ? '' : sidebar.filter}
	/>
{/snippet}

<div class="@container flex h-9 shrink-0 items-center gap-1 pr-1.5 pl-3.5">
	<h2
		class="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase"
	>
		<!-- A narrow sidebar keeps only the count instead of a cut-off word. -->
		<span class="hidden truncate @[12rem]:inline">Connections</span>
		{#if connections.list.length}
			<span class="measured shrink-0 rounded-md bg-hover px-1.5 py-px text-[11px] tracking-normal"
				>{connections.list.length}</span
			>
		{/if}
	</h2>
	<NavicatImport trigger={false} bind:open={importOpen} />
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button
					{...props}
					size="icon-xs"
					variant="ghost"
					class="shrink-0"
					title="Sort, folders and more"
					aria-label="More connection actions"
				>
					<EllipsisIcon />
				</Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end" class="w-56">
			<DropdownMenu.Item onSelect={() => newFolder()}>
				<FolderPlusIcon /> New folder
			</DropdownMenu.Item>
			<DropdownMenu.Item disabled={!canReveal} onSelect={revealActive}>
				<LocateFixedIcon /> Reveal active tab
				<DropdownMenu.Shortcut>{shortcut('E', true)}</DropdownMenu.Shortcut>
			</DropdownMenu.Item>
			<DropdownMenu.Item disabled={!sidebar.open.length} onSelect={() => sidebar.collapseAll()}>
				<ChevronsDownUpIcon /> Collapse all
			</DropdownMenu.Item>
			<DropdownMenu.Separator />
			<DropdownMenu.Sub>
				<DropdownMenu.SubTrigger><ArrowUpDownIcon /> Sort by</DropdownMenu.SubTrigger>
				<DropdownMenu.SubContent class="w-44">
					<DropdownMenu.RadioGroup
						value={sidebar.sort}
						onValueChange={(v) => sidebar.setSort(v as SortMode)}
					>
						{#each SORT_MODES as mode (mode.value)}
							<DropdownMenu.RadioItem value={mode.value}>{mode.label}</DropdownMenu.RadioItem>
						{/each}
					</DropdownMenu.RadioGroup>
					<DropdownMenu.Separator />
					<DropdownMenu.Item
						disabled={foldersSorted || folderNames.length < 2}
						onSelect={sortFoldersByName}
					>
						Sort folders A–Z
					</DropdownMenu.Item>
				</DropdownMenu.SubContent>
			</DropdownMenu.Sub>
			<DropdownMenu.Separator />
			<DropdownMenu.Item onSelect={() => (importOpen = true)}>
				<FileInputIcon /> Import from Navicat…
			</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
	<Button
		size="icon-xs"
		variant="ghost"
		class="shrink-0"
		title="New connection"
		aria-label="New connection"
		onclick={() => onEdit(null)}
	>
		<PlusIcon />
	</Button>
</div>

{#if connections.list.length}
	<div class="relative shrink-0 px-2 pb-1.5">
		<SearchIcon
			class="pointer-events-none absolute top-1/2 left-4 mt-[-3px] size-4 -translate-y-1/2 text-muted-foreground"
		/>
		<input
			bind:this={filterInput}
			bind:value={sidebar.filter}
			placeholder="Filter…"
			title="Filters connection names, and the tables of expanded connections"
			spellcheck="false"
			autocomplete="off"
			aria-label="Filter connections"
			class="h-7 w-full rounded-lg border border-transparent bg-hover/60 pr-7 pl-7 text-[13px] transition-[background-color,border-color] duration-(--dur-micro) placeholder:text-muted-foreground hover:bg-hover focus:border-rule-2 focus:bg-background"
			onkeydown={(e) => {
				if (e.key === 'Escape') {
					sidebar.filter = '';
					e.currentTarget.blur();
				}
			}}
		/>
		{#if filtering}
			<button
				type="button"
				class="absolute top-1/2 right-3.5 mt-[-3px] -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:bg-hover hover:text-foreground"
				title="Clear filter"
				onclick={() => (sidebar.filter = '')}
			>
				<XIcon class="size-3" />
			</button>
		{/if}
	</div>
{/if}

<div
	class="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-lg px-2 pb-2 transition-[background-color] duration-(--dur-micro) {rootDrop &&
	(sidebar.dragging || sidebar.draggingFolder)
		? 'bg-signal-soft/50'
		: ''}"
	bind:this={tree}
	role="tree"
	aria-label="Connections"
	tabindex="-1"
	onkeydown={onTreeKeydown}
	ondragover={onRootDragOver}
	ondragleave={() => (rootDrop = false)}
	ondrop={onRootDrop}
>
	{#each layout.folders as folder (folder.name)}
		<FolderNode
			name={folder.name}
			count={folder.connections.length}
			forceOpen={filtering}
			onRename={rename}
			onRemove={remove}
			onDropConnection={(id, name) => move(id, name, null)}
			onMoveFolder={foldersSorted || filtering ? null : placeFolder}
			onShift={foldersSorted || filtering ? null : (delta) => shiftFolder(folder.name, delta)}
			canMoveUp={folderNames.indexOf(folder.name) > 0}
			canMoveDown={folderNames.indexOf(folder.name) < folderNames.length - 1}
		>
			{#each folder.connections as connection (connection.id)}
				{@render connectionNode(connection, 1)}
			{/each}
		</FolderNode>
	{/each}
	{#each layout.loose as connection (connection.id)}
		{@render connectionNode(connection, 0)}
	{/each}

	{#if !connections.list.length}
		<div class="flex flex-col items-start gap-3 px-2.5 py-6 text-sm text-muted-foreground">
			<p>No connections yet.</p>
			<Button size="sm" variant="outline" onclick={() => onEdit(null)}>
				<PlusIcon /> Add connection
			</Button>
		</div>
	{:else if filtering && !layout.folders.length && !layout.loose.length}
		<div class="px-2.5 py-4 text-[13px] text-muted-foreground">
			<p>Nothing matches “{sidebar.filter}”.</p>
			<Button size="xs" variant="ghost" onclick={() => (sidebar.filter = '')}>Clear filter</Button>
		</div>
	{/if}

	<!-- Always there, so a full list still has empty space to drop onto. -->
	<div data-root-drop role="presentation" class="min-h-6 flex-1"></div>
</div>
