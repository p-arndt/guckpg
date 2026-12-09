<script lang="ts">
	import { version } from '../../../package.json';
	import { shortcut } from '#lib/shortcut.js';
	import AppearanceSettings from './AppearanceSettings.svelte';
	import UpdateButton from './UpdateButton.svelte';
	import WindowControls from './WindowControls.svelte';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import PanelLeftIcon from '@lucide/svelte/icons/panel-left';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';

	interface Props {
		onOpenPalette: () => void;
		onToggleAi: () => void;
		aiOpen: boolean;
		sidebarOpen: boolean;
		onToggleSidebar: () => void;
	}

	let { onOpenPalette, onToggleAi, aiOpen, sidebarOpen, onToggleSidebar }: Props = $props();

	const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
	/** Tauri on macOS draws the traffic lights over the page (`titleBarStyle: Overlay`). */
	const overlayTitleBar = inTauri && /Mac/.test(navigator.userAgent);
	/** On Windows the window has no frame: this bar brings its own window buttons. */
	const windowControls = inTauri && /Windows/.test(navigator.userAgent);
</script>

<!-- The window has no native title bar on macOS: this bar is the drag region and the
traffic lights sit in its left inset. Only the bar itself drags, never its controls. -->
<header
	class="flex h-12 shrink-0 items-center gap-3 {windowControls ? 'pr-0' : 'pr-2'} {overlayTitleBar
		? 'pl-[84px]'
		: 'pl-3'}"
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

	<div class="flex flex-1 basis-0 items-center justify-end gap-0.5" data-tauri-drag-region>
		<UpdateButton />
		<Tooltip.Root>
			<Tooltip.Trigger>
				{#snippet child({ props })}
					<Button
						{...props}
						size="icon-sm"
						variant="ghost"
						class={aiOpen ? 'bg-hover text-foreground' : 'text-ink-2'}
						aria-label="AI assistant"
						aria-pressed={aiOpen}
						onclick={onToggleAi}
					>
						<SparklesIcon />
					</Button>
				{/snippet}
			</Tooltip.Trigger>
			<Tooltip.Content>AI assistant</Tooltip.Content>
		</Tooltip.Root>
		<AppearanceSettings />
	</div>
	{#if windowControls}
		<div class="bg-rule mx-1 h-4 w-px shrink-0" aria-hidden="true"></div>
		<WindowControls />
	{/if}
</header>
