<script lang="ts">
	import ServerIcon from '@lucide/svelte/icons/server';
	import LockIcon from '@lucide/svelte/icons/lock';
	import PlugIcon from '@lucide/svelte/icons/plug';
	import UnplugIcon from '@lucide/svelte/icons/unplug';
	import SquareTerminalIcon from '@lucide/svelte/icons/square-terminal';
	import * as ContextMenu from '#lib/components/ui/context-menu/index.js';
	import { toast } from 'svelte-sonner';
	import { errorMessage, type ConnectionConfig } from '#lib/api.js';
	import { Resource } from '#lib/resource.svelte.js';
	import { connectionUrl } from '#lib/sidebar.js';
	import { catalog } from '#lib/state/catalog.js';
	import { connections } from '#lib/state/connections.svelte.js';
	import { sidebar } from '#lib/state/sidebar.svelte.js';
	import { tabs } from '#lib/state/tabs.svelte.js';
	import { tools, type ToolKind } from '#lib/state/tools.svelte.js';
	import TreeRow from './TreeRow.svelte';
	import TreeAction from './TreeAction.svelte';
	import DatabaseNode from './DatabaseNode.svelte';
	import RolesNode from './RolesNode.svelte';

	interface Props {
		connection: ConnectionConfig;
		depth?: number;
		/** False while the list is sorted: a drop only picks the folder. */
		reorderable?: boolean;
		/** Every folder name, for "Move to folder". */
		folders: string[];
		onEdit: (c: ConnectionConfig) => void;
		onDelete: (c: ConnectionConfig) => void;
		onDuplicate: (c: ConnectionConfig) => void;
		/** Place the dragged connection; `beforeId` null appends to `folder`. */
		onMove: (id: string, folder: string | null, beforeId: string | null) => void;
		onNewFolder: (c: ConnectionConfig) => void;
		/** Sidebar filter for table names; empty when the filter matches the connection itself. */
		objectFilter?: string;
	}

	let {
		connection,
		depth = 0,
		reorderable = true,
		folders,
		onEdit,
		onDelete,
		onDuplicate,
		onMove,
		onNewFolder,
		objectFilter = ''
	}: Props = $props();

	const databases = new Resource(() => catalog.databases(connection.id));
	let dropTarget = $state(false);

	const status = $derived(connections.status[connection.id] ?? 'idle');
	const info = $derived(connections.info[connection.id]);
	const expanded = $derived(sidebar.isOpen(connection.id));
	const connected = $derived(status === 'connected');
	/** The database a new query or tool uses when none is picked. */
	const defaultDatabase = $derived(info?.database ?? connection.database);
	const active = $derived(tabs.active?.connectionId === connection.id);

	async function loadDatabases(): Promise<boolean> {
		if (await databases.load()) return true;
		if (databases.failed) {
			sidebar.setOpen(connection.id, false);
			toast.error(`${connection.name}: ${errorMessage(databases.error)}`);
		}
		return false;
	}

	async function open() {
		try {
			if (status !== 'connected') await connections.connect(connection.id);
			if (await loadDatabases()) sidebar.setOpen(connection.id, true);
		} catch (e) {
			sidebar.setOpen(connection.id, false);
			toast.error(`${connection.name}: ${errorMessage(e)}`);
		}
	}

	// Opened from elsewhere (command palette) or remounted in another folder.
	$effect(() => {
		if (expanded && status === 'connected' && databases.data === null && !databases.loading) {
			if (!databases.failed) void loadDatabases();
		}
	});

	async function toggle() {
		if (expanded) sidebar.setOpen(connection.id, false);
		else await open();
	}

	/**
	 * A click expands or collapses a connected connection, like any tree row. An idle
	 * one only connects on double-click or Enter, so a stray click never opens a
	 * session to production. The second click of a double-click is ignored, so the
	 * habitual double-click toggles once.
	 */
	function onRowClick(e: MouseEvent) {
		if (e.detail === 0 || (connected && e.detail === 1)) void toggle();
	}

	function onRowDblClick() {
		if (!connected) void open();
	}

	function newQuery() {
		tabs.openQuery(connection.id, defaultDatabase);
	}

	function openTool(kind: ToolKind) {
		tools.open(kind, connection.id, defaultDatabase);
	}

	async function disconnect() {
		if (!(await tabs.requestCloseForConnection(connection.id))) return;
		try {
			await connections.disconnect(connection.id);
		} catch (e) {
			toast.error(`${connection.name}: ${errorMessage(e)}`);
			return;
		}
		sidebar.setOpen(connection.id, false);
		databases.reset();
	}

	function refresh() {
		connections.refresh(connection.id);
		void open();
	}

	async function copyUrl() {
		await navigator.clipboard.writeText(connectionUrl(connection));
		toast.success('Copied connection URL (without password)');
	}

	function onDragStart(e: DragEvent) {
		sidebar.dragging = connection.id;
		e.dataTransfer?.setData('text/plain', connection.name);
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
	}

	function onDragOver(e: DragEvent) {
		if (!sidebar.dragging || sidebar.dragging === connection.id) return;
		e.preventDefault();
		e.stopPropagation();
		dropTarget = true;
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		e.stopPropagation();
		dropTarget = false;
		const id = sidebar.dragging;
		sidebar.dragging = null;
		if (id && id !== connection.id) onMove(id, connection.folder, connection.id);
	}

	// The default database first: it is where people usually work.
	const ordered = $derived([
		...(databases.data ?? []).filter((d) => d === connection.database),
		...(databases.data ?? []).filter((d) => d !== connection.database)
	]);
</script>

<ContextMenu.Root>
	<ContextMenu.Trigger>
		{#snippet child({ props })}
			<div class="relative shrink-0">
				{#if dropTarget && reorderable}
					<div
						class="pointer-events-none absolute inset-x-1 -top-px z-10 h-0.5 rounded-full bg-signal"
					></div>
				{/if}
				<TreeRow
					{...props}
					data-connection-id={connection.id}
					{depth}
					{expanded}
					active={active ? 'path' : false}
					loading={status === 'connecting'}
					label={connection.name}
					title={connected ? connection.name : `${connection.name} — double-click to connect`}
					onclick={onRowClick}
					ondblclick={onRowDblClick}
					draggable="true"
					ondragstart={onDragStart}
					ondragend={() => (sidebar.dragging = null)}
					ondragover={onDragOver}
					ondragleave={() => (dropTarget = false)}
					ondrop={onDrop}
					class={sidebar.dragging === connection.id ? 'opacity-50' : ''}
				>
					{#snippet icon()}
						<span class="relative">
							<ServerIcon
								class="size-4"
								style={connection.color ? `color: ${connection.color}` : ''}
							/>
							{#if status === 'connected'}
								<span
									class="absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full bg-ok ring-2 ring-sidebar"
								></span>
							{:else if status === 'error'}
								<span
									class="absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full bg-bad ring-2 ring-sidebar"
								></span>
							{/if}
						</span>
					{/snippet}
					{#snippet trailing()}
						{#if connection.readOnly}
							<LockIcon class="size-3 text-muted-foreground" />
						{/if}
						{#if connection.ssh}
							<span class="text-[11px] text-muted-foreground" title="Connects through an SSH tunnel"
								>ssh</span
							>
						{/if}
					{/snippet}
					{#snippet actions()}
						{#if connected}
							<TreeAction label="New query" onclick={newQuery}><SquareTerminalIcon /></TreeAction>
							<TreeAction label="Disconnect" onclick={disconnect}><UnplugIcon /></TreeAction>
						{:else if status !== 'connecting'}
							<TreeAction label="Connect" onclick={open}><PlugIcon /></TreeAction>
						{/if}
					{/snippet}
				</TreeRow>
			</div>
		{/snippet}
	</ContextMenu.Trigger>
	<ContextMenu.Content class="w-56">
		{#if connected}
			<ContextMenu.Item onSelect={newQuery}>New query</ContextMenu.Item>
			<ContextMenu.Item onSelect={() => openTool('sessions')}>Sessions…</ContextMenu.Item>
			<ContextMenu.Item onSelect={() => openTool('backup')}>Backup and restore…</ContextMenu.Item>
			<ContextMenu.Item onSelect={() => openTool('compare')}>Compare schemas…</ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Item onSelect={refresh}>Refresh</ContextMenu.Item>
			<ContextMenu.Item onSelect={disconnect}>Disconnect</ContextMenu.Item>
		{:else}
			<ContextMenu.Item onSelect={open}>Connect</ContextMenu.Item>
		{/if}
		<ContextMenu.Separator />
		<ContextMenu.Item onSelect={() => onEdit(connection)}>Edit…</ContextMenu.Item>
		<ContextMenu.Item onSelect={() => onDuplicate(connection)}>Duplicate</ContextMenu.Item>
		<ContextMenu.Sub>
			<ContextMenu.SubTrigger>Move to folder</ContextMenu.SubTrigger>
			<ContextMenu.SubContent class="w-48">
				{#each folders as folder (folder)}
					<ContextMenu.Item
						disabled={folder === connection.folder}
						onSelect={() => onMove(connection.id, folder, null)}
					>
						{folder}
					</ContextMenu.Item>
				{/each}
				{#if connection.folder}
					<ContextMenu.Item onSelect={() => onMove(connection.id, null, null)}>
						No folder
					</ContextMenu.Item>
				{/if}
				{#if folders.length || connection.folder}<ContextMenu.Separator />{/if}
				<ContextMenu.Item onSelect={() => onNewFolder(connection)}>New folder…</ContextMenu.Item>
			</ContextMenu.SubContent>
		</ContextMenu.Sub>
		<ContextMenu.Item onSelect={copyUrl}>Copy URL</ContextMenu.Item>
		<ContextMenu.Separator />
		<ContextMenu.Item variant="destructive" onSelect={() => onDelete(connection)}>
			Delete…
		</ContextMenu.Item>
		{#if info}
			<ContextMenu.Separator />
			<ContextMenu.Label class="text-xs font-normal text-muted-foreground">
				PostgreSQL {info.version}
			</ContextMenu.Label>
		{/if}
	</ContextMenu.Content>
</ContextMenu.Root>

{#if expanded}
	<RolesNode connectionId={connection.id} readOnly={connection.readOnly} depth={depth + 1} />
	{#each ordered as database (database)}
		<DatabaseNode connectionId={connection.id} {database} depth={depth + 1} filter={objectFilter} />
	{/each}
{/if}
