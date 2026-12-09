<script lang="ts">
	import type { Snippet } from 'svelte';
	import FolderIcon from '@lucide/svelte/icons/folder';
	import FolderOpenIcon from '@lucide/svelte/icons/folder-open';
	import * as ContextMenu from '#lib/components/ui/context-menu/index.js';
	import { sidebar } from '#lib/state/sidebar.svelte.js';
	import TreeRow from './TreeRow.svelte';

	interface Props {
		name: string;
		count: number;
		/** Filtering shows matches even in collapsed folders. */
		forceOpen: boolean;
		onRename: (name: string) => void;
		onRemove: (name: string) => void;
		onDropConnection: (id: string, folder: string) => void;
		/** Place folder `dragged` before this one; null when folders are sorted by name. */
		onMoveFolder: ((dragged: string, before: string) => void) | null;
		/** Move this folder one place up (-1) or down (1); null at that end. */
		onShift: ((delta: -1 | 1) => void) | null;
		canMoveUp: boolean;
		canMoveDown: boolean;
		children: Snippet;
	}

	let {
		name,
		count,
		forceOpen,
		onRename,
		onRemove,
		onDropConnection,
		onMoveFolder,
		onShift,
		canMoveUp,
		canMoveDown,
		children
	}: Props = $props();

	/** `into`: a connection lands in this folder; `before`: a folder lands above it. */
	let dropTarget = $state<'into' | 'before' | null>(null);
	const expanded = $derived(forceOpen || !sidebar.isCollapsed(name));

	function onDragStart(e: DragEvent) {
		if (!onMoveFolder) {
			e.preventDefault();
			return;
		}
		sidebar.draggingFolder = name;
		e.dataTransfer?.setData('text/plain', name);
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
	}

	function onDragOver(e: DragEvent) {
		const folder = sidebar.draggingFolder;
		if (sidebar.dragging) dropTarget = 'into';
		else if (folder && folder !== name && onMoveFolder) dropTarget = 'before';
		else return;
		e.preventDefault();
		e.stopPropagation();
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		e.stopPropagation();
		dropTarget = null;
		const id = sidebar.dragging;
		const folder = sidebar.draggingFolder;
		sidebar.dragging = null;
		sidebar.draggingFolder = null;
		if (id) onDropConnection(id, name);
		else if (folder && folder !== name) onMoveFolder?.(folder, name);
	}
</script>

<ContextMenu.Root>
	<ContextMenu.Trigger>
		{#snippet child({ props })}
			<div class="relative shrink-0">
				{#if dropTarget === 'before'}
					<div
						class="pointer-events-none absolute inset-x-1 -top-px z-10 h-0.5 rounded-full bg-signal"
					></div>
				{/if}
				<TreeRow
					{...props}
					depth={0}
					{expanded}
					label={name}
					title={onMoveFolder ? `${name} — drag to reorder` : name}
					onclick={(e) => {
						if (e.detail <= 1) sidebar.toggle(name);
					}}
					draggable={onMoveFolder ? 'true' : 'false'}
					ondragstart={onDragStart}
					ondragend={() => (sidebar.draggingFolder = null)}
					ondragover={onDragOver}
					ondragleave={() => (dropTarget = null)}
					ondrop={onDrop}
					class="font-medium {dropTarget === 'into'
						? 'bg-signal-soft ring-1 ring-signal ring-inset'
						: ''} {sidebar.draggingFolder === name ? 'opacity-50' : ''}"
				>
					{#snippet icon()}
						{#if expanded}
							<FolderOpenIcon class="size-3.5" />
						{:else}
							<FolderIcon class="size-3.5" />
						{/if}
					{/snippet}
					{#snippet trailing()}
						<span class="measured text-xs text-muted-foreground">{count}</span>
					{/snippet}
				</TreeRow>
			</div>
		{/snippet}
	</ContextMenu.Trigger>
	<ContextMenu.Content class="w-52">
		<ContextMenu.Item onSelect={() => sidebar.toggle(name)}>
			{expanded ? 'Collapse' : 'Expand'}
		</ContextMenu.Item>
		<ContextMenu.Item onSelect={() => onRename(name)}>Rename…</ContextMenu.Item>
		<ContextMenu.Item disabled={!onShift || !canMoveUp} onSelect={() => onShift?.(-1)}>
			Move up
		</ContextMenu.Item>
		<ContextMenu.Item disabled={!onShift || !canMoveDown} onSelect={() => onShift?.(1)}>
			Move down
		</ContextMenu.Item>
		<ContextMenu.Separator />
		<ContextMenu.Item variant="destructive" onSelect={() => onRemove(name)}>
			Remove folder
		</ContextMenu.Item>
		<ContextMenu.Label class="text-xs font-normal text-muted-foreground">
			Connections move to the top level.
		</ContextMenu.Label>
	</ContextMenu.Content>
</ContextMenu.Root>

{#if expanded}
	{@render children()}
	{#if count === 0}
		<p class="py-1 pl-11 text-[13px] text-muted-foreground">Drag connections here</p>
	{/if}
{/if}
