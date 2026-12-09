<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		onclick: () => void;
		children: Snippet;
	}

	let { label, onclick, children }: Props = $props();
</script>

<!-- Out of the tab order: the row's context menu has the same action for the keyboard. -->
<button
	type="button"
	tabindex="-1"
	aria-label={label}
	title={label}
	class="flex size-5 items-center justify-center rounded-md text-muted-foreground transition-[background-color,color] duration-(--dur-micro) hover:bg-background hover:text-foreground [&_svg]:size-3.5"
	onclick={(e) => {
		e.stopPropagation();
		onclick();
	}}
	ondblclick={(e) => e.stopPropagation()}
>
	{@render children()}
</button>
