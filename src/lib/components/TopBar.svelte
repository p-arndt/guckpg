<script lang="ts">
	import { version } from '../../../package.json';
	import { shortcut } from '#lib/shortcut.js';
	import AppearanceSettings from './AppearanceSettings.svelte';
	import UpdateButton from './UpdateButton.svelte';
	import BotIcon from '@lucide/svelte/icons/bot';
	import PanelLeftIcon from '@lucide/svelte/icons/panel-left';
	import SquareTerminalIcon from '@lucide/svelte/icons/square-terminal';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import { connections } from '#lib/state/connections.svelte.js';
	import { tabs } from '#lib/state/tabs.svelte.js';

	interface Props {
		onNewQuery: () => void;
		onOpenPalette: () => void;
		onToggleAi: () => void;
		aiOpen: boolean;
		sidebarOpen: boolean;
		onToggleSidebar: () => void;
	}

	let { onNewQuery, onOpenPalette, onToggleAi, aiOpen, sidebarOpen, onToggleSidebar }: Props =
		$props();

	/** Tauri on macOS draws the traffic lights over the page (`titleBarStyle: Overlay`). */
	const overlayTitleBar =
		typeof window !== 'undefined' &&
		'__TAURI_INTERNALS__' in window &&
		/Mac/.test(navigator.userAgent);

	const canQuery = $derived(
		!!tabs.active || connections.list.some((c) => connections.status[c.id] === 'connected')
	);
</script>

<!-- The window has no native title bar on macOS: this bar is the drag region and the
traffic lights sit in its left inset. Only the bar itself drags, never its controls. -->
<header
	class="flex h-12 shrink-0 items-center gap-3 pr-2 {overlayTitleBar ? 'pl-[84px]' : 'pl-3'}"
	data-tauri-drag-region
>
	<Button
		size="icon-sm"
		variant="ghost"
		class="aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-hover aria-expanded:hover:text-foreground"
		aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
		aria-expanded={sidebarOpen}
		aria-controls="sidebar"
		title={`${sidebarOpen ? 'Hide' : 'Show'} sidebar (${shortcut('B')})`}
		onclick={onToggleSidebar}><PanelLeftIcon /></Button
	>
	<div class="flex shrink-0 items-baseline gap-1.5" data-tauri-drag-region>
		<span class="text-[15px] font-semibold tracking-[-0.02em]" data-tauri-drag-region>pieg</span>
		<span class="text-xs text-muted-foreground" data-tauri-drag-region>v{version}</span>
	</div>

	<!-- Free space: the window drags from here. The connection a query runs on is
	     picked in the query tab, and connection tools sit in the sidebar menus. -->
	<div class="min-w-0 flex-1 basis-0 self-stretch" data-tauri-drag-region></div>

	<button
		type="button"
		class="flex h-8 w-full max-w-md min-w-40 flex-[2] basis-0 items-center gap-2 rounded-lg border bg-background px-2.5 text-[13px] text-muted-foreground shadow-panel transition-[border-color,color] duration-(--dur-micro) hover:border-rule-2 hover:text-foreground"
		onclick={onOpenPalette}
	>
		<SearchIcon class="size-4 shrink-0" />
		<span class="truncate">Go to table, tab, connection…</span>
		<kbd class="key ml-auto">{shortcut('K')}</kbd>
	</button>

	<div class="flex flex-1 basis-0 items-center justify-end gap-1" data-tauri-drag-region>
		<Button
			size="sm"
			variant="outline"
			disabled={!canQuery}
			onclick={onNewQuery}
			title="New query ({shortcut('T')})"
		>
			<SquareTerminalIcon /> New query
		</Button>
		<Tooltip.Root>
			<Tooltip.Trigger>
				{#snippet child({ props })}
					<Button
						{...props}
						size="sm"
						variant={aiOpen ? 'secondary' : 'ghost'}
						aria-pressed={aiOpen}
						onclick={onToggleAi}
					>
						<BotIcon /> AI
					</Button>
				{/snippet}
			</Tooltip.Trigger>
			<Tooltip.Content>AI assistant</Tooltip.Content>
		</Tooltip.Root>
		<UpdateButton />
		<AppearanceSettings />
	</div>
</header>
