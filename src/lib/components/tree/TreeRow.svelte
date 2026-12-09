<script lang="ts">
	import type { Snippet } from 'svelte';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import LoaderIcon from '@lucide/svelte/icons/loader-circle';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	interface Props extends HTMLButtonAttributes {
		depth: number;
		/** undefined for leaves */
		expanded?: boolean;
		loading?: boolean;
		showChevron?: boolean;
		/** The row belongs to the active tab: `strong` for the tab's own object, `path` for its parents. */
		active?: 'strong' | 'path' | false;
		icon?: Snippet;
		trailing?: Snippet;
		/**
		 * Quick buttons shown on hover or focus, over the trailing content. They sit
		 * beside the row button (buttons cannot nest) and stay out of the tab order:
		 * the context menu offers the same actions to the keyboard.
		 */
		actions?: Snippet;
		label: string;
	}

	let {
		depth,
		expanded,
		loading = false,
		showChevron = true,
		active = false,
		icon,
		trailing,
		actions,
		label,
		class: className,
		...rest
	}: Props = $props();
</script>

{#snippet row()}
	<button
		title={label}
		{...rest}
		type="button"
		role="treeitem"
		aria-level={depth + 1}
		aria-expanded={expanded}
		aria-busy={loading || undefined}
		aria-current={active === 'strong' ? 'true' : undefined}
		data-active={active || undefined}
		class={cn(
			'group flex h-[26px] w-full shrink-0 items-center gap-1.5 rounded-lg pr-2 text-left text-[13px] text-ink-2 transition-[background-color,color] duration-(--dur-micro) hover:bg-hover hover:text-foreground data-[state=open]:bg-hover data-[state=open]:text-foreground',
			active === 'path' && 'font-medium text-foreground',
			active === 'strong' && 'bg-signal-soft font-medium text-foreground hover:bg-signal-soft',
			className
		)}
		style:padding-left="{depth * 10 +
			(loading || (showChevron && expanded !== undefined) ? 4 : 22)}px"
	>
		{#if loading || (showChevron && expanded !== undefined)}
			<span class="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
				{#if loading}
					<LoaderIcon class="size-3.5 animate-spin" />
				{:else if expanded !== undefined}
					<ChevronRightIcon
						class="size-3.5 transition-transform duration-(--dur-micro) {expanded
							? 'rotate-90'
							: ''}"
					/>
				{/if}
			</span>
		{/if}
		{#if icon}<span class="flex shrink-0 items-center text-muted-foreground">{@render icon()}</span
			>{/if}
		<span class="min-w-0 flex-1 truncate">{label}</span>
		{#if trailing}<span
				class="flex shrink-0 items-center gap-1.5 whitespace-nowrap {actions
					? 'group-focus-within/row:invisible group-hover/row:invisible'
					: ''}">{@render trailing()}</span
			>{/if}
	</button>
{/snippet}

{#if actions}
	<div class="group/row relative shrink-0">
		{@render row()}
		<div
			class="pointer-events-none absolute inset-y-0 right-1 flex items-center gap-0.5 opacity-0 transition-opacity duration-(--dur-micro) group-focus-within/row:pointer-events-auto group-focus-within/row:opacity-100 group-hover/row:pointer-events-auto group-hover/row:opacity-100"
		>
			{@render actions()}
		</div>
	</div>
{:else}
	{@render row()}
{/if}
