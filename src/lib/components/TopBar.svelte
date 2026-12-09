<script lang="ts">
	import { version } from '../../../package.json';
	import { shortcut } from '#lib/shortcut.js';
	import WindowControls from './WindowControls.svelte';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import UpdateButton from './UpdateButton.svelte';
	import PanelLeftIcon from '@lucide/svelte/icons/panel-left';
	import SearchIcon from '@lucide/svelte/icons/search';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { connections } from '#lib/state/connections.svelte.js';
	import { tabs } from '#lib/state/tabs.svelte.js';

	interface Props {
		onOpenPalette: () => void;
		onToggleAi: () => void;
		aiOpen: boolean;
		sidebarOpen: boolean;
		onToggleSidebar: () => void;
		/** Show the active tab's object in the sidebar tree. */
		onRevealActive?: () => void;
	}

	let { onOpenPalette, onToggleAi, aiOpen, sidebarOpen, onToggleSidebar, onRevealActive }: Props =
		$props();

	const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
	/** Tauri on macOS draws the traffic lights over the page (`titleBarStyle: Overlay`). */
	const overlayTitleBar = inTauri && /Mac/.test(navigator.userAgent);
	/** On Windows the window has no frame: this bar brings its own window buttons. */
	const windowControls = inTauri && /Windows/.test(navigator.userAgent);

	/** Where the active tab works: connection › database (› object). Read-only, like a path. */
	const crumbs = $derived.by(() => {
		const tab = tabs.active;
		const connection = tab && connections.get(tab.connectionId);
		if (!tab || !connection) return null;
		const object =
			tab.kind === 'table'
				? tab.schema === 'public'
					? tab.table
					: `${tab.schema}.${tab.table}`
				: tab.kind === 'diagram'
					? tab.schema
					: null;
		return {
			connection,
			connected: connections.status[connection.id] === 'connected',
			database: tab.database,
			object
		};
	});

	/** One look for both panel toggles: a quiet bordered tile, filled while its panel is open. */
	const tile =
		'flex size-8 shrink-0 items-center justify-center rounded-lg border text-ink-2 transition-[background-color,border-color,color] duration-(--dur-micro) hover:border-rule-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-signal [&_svg]:size-4';
</script>

<!-- The window has no native title bar on macOS or Windows: this bar is the drag
region. Only the bar itself drags, never its controls. -->
<header
	class="flex h-12 shrink-0 items-center gap-3 {windowControls ? 'pr-0' : 'pr-3'} {overlayTitleBar
		? 'pl-[84px]'
		: 'pl-3'}"
	data-tauri-drag-region
>
	<div class="flex min-w-0 flex-1 basis-0 items-center gap-3" data-tauri-drag-region>
		<button
			type="button"
			class="{tile} {sidebarOpen ? 'bg-hover/70' : 'bg-transparent'}"
			aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
			aria-expanded={sidebarOpen}
			aria-controls="sidebar"
			title={`${sidebarOpen ? 'Hide' : 'Show'} sidebar (${shortcut('B')})`}
			onclick={onToggleSidebar}
		>
			<PanelLeftIcon strokeWidth={1.75} />
		</button>
		<div class="flex shrink-0 items-baseline gap-1.5" data-tauri-drag-region>
			<span class="text-[15px] font-semibold tracking-[-0.02em]" data-tauri-drag-region>pieg</span>
			<span class="text-xs text-muted-foreground" data-tauri-drag-region>v{version}</span>
		</div>
		{#if crumbs}
			<button
				type="button"
				class="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-[13px] text-ink-2 transition-[background-color,color] duration-(--dur-micro) hover:bg-hover/60 hover:text-foreground"
				title="Show in sidebar ({shortcut('E', true)})"
				onclick={onRevealActive}
			>
				<span
					class="size-1.5 shrink-0 rounded-full {crumbs.connected
						? 'bg-ok'
						: 'bg-muted-foreground/50'}"
					aria-hidden="true"
				></span>
				<span class="truncate font-medium text-foreground">{crumbs.connection.name}</span>
				<ChevronRightIcon class="size-3.5 shrink-0 text-muted-foreground" />
				<span class="truncate">{crumbs.database}</span>
				{#if crumbs.object}
					<ChevronRightIcon class="size-3.5 shrink-0 text-muted-foreground" />
					<span class="truncate font-mono text-xs">{crumbs.object}</span>
				{/if}
			</button>
		{/if}
	</div>

	<button
		type="button"
		class="flex h-8 w-full max-w-md min-w-40 flex-[1.4] basis-0 items-center gap-2 rounded-lg border bg-background/60 px-2.5 text-[13px] text-muted-foreground transition-[border-color,color] duration-(--dur-micro) hover:border-rule-2 hover:text-foreground"
		onclick={onOpenPalette}
	>
		<SearchIcon class="size-4 shrink-0" strokeWidth={1.75} />
		<span class="truncate">Go to table, tab, connection…</span>
		<kbd class="key ml-auto">{shortcut('K')}</kbd>
	</button>

	<div class="flex flex-1 basis-0 items-center justify-end gap-2" data-tauri-drag-region>
		<UpdateButton />
		<button
			type="button"
			class="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium transition-[background-color,border-color,color] duration-(--dur-micro) hover:border-rule-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-signal {aiOpen
				? 'border-signal/50 bg-signal-soft text-foreground'
				: 'bg-transparent text-ink-2'}"
			aria-expanded={aiOpen}
			aria-controls="ai"
			title={aiOpen ? 'Hide the AI assistant' : 'Ask the AI assistant about your database'}
			onclick={onToggleAi}
		>
			<SparklesIcon class="size-4" strokeWidth={1.75} /> AI
		</button>
		{#if windowControls}
			<WindowControls />
		{/if}
	</div>
</header>
