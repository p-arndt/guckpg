<script lang="ts">
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { tools, type ToolKind } from '#lib/state/tools.svelte.js';
	import BackupDialog from './BackupDialog.svelte';
	import SchemaCompare from './SchemaCompare.svelte';
	import SessionMonitor from './SessionMonitor.svelte';

	const target = $derived(tools.current);

	const isOpen = (kind: ToolKind) => tools.current?.kind === kind;
	/** Closing a dialog clears the target. */
	const setOpen = (kind: ToolKind) => (open: boolean) => {
		if (!open && isOpen(kind)) tools.close();
	};
</script>

{#if target?.kind === 'backup'}
	<BackupDialog
		bind:open={() => isOpen('backup'), setOpen('backup')}
		id={target?.connectionId ?? ''}
		database={target?.database ?? ''}
	/>
{:else if target?.kind === 'compare'}
	<SchemaCompare
		bind:open={() => isOpen('compare'), setOpen('compare')}
		sourceId={target?.connectionId ?? ''}
		sourceDatabase={target?.database ?? ''}
	/>
{:else if target?.kind === 'sessions'}
	<Dialog.Root bind:open={() => isOpen('sessions'), setOpen('sessions')}>
		<Dialog.Content class="h-[70vh] sm:max-w-5xl">
			<Dialog.Header>
				<Dialog.Title>Server sessions</Dialog.Title>
				<Dialog.Description>Current activity in {target?.database}.</Dialog.Description>
			</Dialog.Header>
			<SessionMonitor connectionId={target?.connectionId ?? ''} database={target?.database ?? ''} />
		</Dialog.Content>
	</Dialog.Root>
{/if}
