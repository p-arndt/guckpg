<script lang="ts">
	import { shortcut } from '#lib/shortcut.js';
	import LoaderIcon from '@lucide/svelte/icons/loader-circle';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import TableIcon from '@lucide/svelte/icons/table-2';
	import { api, errorMessage, type AppError, type Notice, type QueryOutput } from '#lib/api.js';
	import { confirmDiscard } from '#lib/state/confirm.svelte.js';
	import { toast } from 'svelte-sonner';
	import { formatCount, formatDuration, plural } from '#lib/format.js';
	import { commandName, splitStatements } from '#lib/sql-text.js';
	import type { ComponentProps } from 'svelte';
	import ResultGrid from './ResultGrid.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import SqlBlock from './SqlBlock.svelte';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { EXPORT_FORMATS, exportResult, type ExportFormat } from '#lib/result-export.js';
	import { qualified } from '#lib/sql-quote.js';

	interface Props {
		running: boolean;
		output: QueryOutput | null;
		error: AppError | null;
		sql?: string;
		notices?: Notice[];
		/** The run started in a failed transaction, where COMMIT rolls back. */
		ranInFailed?: boolean;
		tabId?: string;
		editTarget?: ComponentProps<typeof ResultGrid>['editTarget'];
		onSaved?: () => void;
		onDirtyChange?: (count: number) => void;
	}

	let {
		running,
		output,
		error,
		sql = '',
		notices = [],
		ranInFailed = false,
		tabId,
		editTarget = null,
		onSaved,
		onDirtyChange
	}: Props = $props();

	let picked = $state<number | null>(null);
	let page = $state(0);
	let pageRows = $state.raw<(string | null)[][] | null>(null);
	let pageBusy = $state(false);
	let dirty = $state(0);

	// The last result with rows is what people want to see after a script.
	const defaultIndex = $derived.by(() => {
		const results = output?.results ?? [];
		for (let i = results.length - 1; i >= 0; i--) if (results[i].columns.length) return i;
		return results.length - 1;
	});

	$effect(() => {
		void output;
		picked = null;
		page = 0;
		pageRows = null;
	});

	const index = $derived(picked ?? defaultIndex);
	const current = $derived(output?.results[index]);
	const displayedRows = $derived(pageRows ?? current?.rows ?? []);
	const pageSize = $derived(current?.rows.length ?? 0);
	const pageCount = $derived(pageSize ? Math.ceil((current?.rowCount ?? 0) / pageSize) : 0);

	async function changePage(next: number) {
		if (!tabId || !output?.cacheId || pageBusy || next < 0 || next >= pageCount) return;
		if (!(await confirmDiscard(dirty))) return;
		const source = output;
		const result = index;
		pageBusy = true;
		try {
			const rows =
				next === 0
					? source.results[result].rows
					: await api.queryResultPage(tabId, source.cacheId!, result, next);
			if (output !== source || index !== result) return;
			pageRows = rows;
			page = next;
		} catch (e) {
			toast.error(errorMessage(e));
		} finally {
			pageBusy = false;
		}
	}

	let exporting = $state(false);

	/** Every row of the shown result: the first page is here, the rest comes from the cache. */
	async function allRows(): Promise<(string | null)[][]> {
		const result = current;
		if (!result) return [];
		if (!tabId || !output?.cacheId || pageCount <= 1) return result.rows;
		const rows = [...result.rows];
		for (let p = 1; p < pageCount; p++)
			rows.push(...(await api.queryResultPage(tabId, output.cacheId, index, p)));
		return rows;
	}

	async function exportAs(format: ExportFormat, target: 'file' | 'clipboard') {
		const result = current;
		if (!result || exporting) return;
		const spec = EXPORT_FORMATS.find((f) => f.value === format)!;
		const name = result.source?.table ?? 'query-result';
		exporting = true;
		try {
			let path: string | null = null;
			if (target === 'file') {
				path = await api.chooseFile(true, `${name}.${spec.extension}`, spec.extension);
				if (!path) return;
			}
			const rows = await allRows();
			const table = result.source
				? qualified(result.source.schema, result.source.table)
				: 'my_table';
			const text = exportResult(format, result.columns, rows, table);
			if (path) await api.saveTextFile(path, text);
			else await navigator.clipboard.writeText(text);
			const count = plural(rows.length, 'row');
			const partial = result.truncated && rows.length < result.rowCount;
			const message = path
				? `Exported ${count} as ${spec.label}`
				: `Copied ${count} as ${spec.label}`;
			if (partial)
				toast.warning(`${message}: the first ${count} of ${formatCount(result.rowCount)}`);
			else toast.success(message);
		} catch (e) {
			toast.error(errorMessage(e));
		} finally {
			exporting = false;
		}
	}

	const statements = $derived.by(() => {
		const parts = splitStatements(sql);
		return parts.length === output?.results.length ? parts : [];
	});

	const COUNTING = ['INSERT', 'UPDATE', 'DELETE', 'MERGE', 'COPY'];
	const commands = $derived(statements.map((s) => commandName(s.text)));
	const command = $derived(commands[index]);
	const commitRolledBack = $derived(ranInFailed && index === 0 && command === 'COMMIT');
	/** Whether "n rows affected" means anything for result `i`; a BEGIN always reports 0. */
	const counts = (i: number) =>
		!commands[i] || COUNTING.includes(commands[i]) || (output?.results[i].rowCount ?? 0) > 0;
</script>

<div class="flex h-full min-h-0 flex-col">
	{#if running || output || error}
		<div class="flex h-9 shrink-0 items-center gap-3 border-b px-3 text-xs text-muted-foreground">
			{#if output && output.results.length > 1}
				<div class="flex min-w-0 gap-1 overflow-x-auto" role="tablist" aria-label="Results">
					{#each output.results as result, i (i)}
						<button
							type="button"
							role="tab"
							aria-selected={i === index}
							class="flex h-6 max-w-64 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 transition-[background-color,color] duration-(--dur-micro) {i ===
							index
								? 'bg-hover text-foreground'
								: 'hover:bg-hover/60 hover:text-foreground'}"
							onclick={() => {
								picked = i;
								page = 0;
								pageRows = null;
							}}
						>
							<span class="measured text-muted-foreground">{i + 1}</span>
							{#if statements[i]}
								<span class="truncate font-mono" title={statements[i].text}
									>{statements[i].text.replace(/\s+/g, ' ')}</span
								>
							{/if}
							{#if result.columns.length || counts(i)}
								<span class="shrink-0 text-muted-foreground">
									<span class="measured">{formatCount(result.rowCount)}</span>
									{result.columns.length ? 'rows' : 'affected'}
								</span>
							{/if}
						</button>
					{/each}
				</div>
			{:else}
				<span class="text-[13px] font-medium text-foreground">Results</span>
			{/if}
			<div class="ml-auto flex shrink-0 items-center gap-3" role="status">
				{#if running}
					<LoaderIcon class="size-3.5 animate-spin text-cool" />
					<span>Running…</span>
				{:else if error}
					<span class="text-bad">Failed</span>
				{:else if output}
					{#if tabId && output.cacheId && pageCount > 1}
						<Button
							size="sm"
							variant="outline"
							disabled={page === 0 || pageBusy || running}
							onclick={() => changePage(page - 1)}
							aria-label="Previous page">Previous</Button
						>
						<span
							>Page {page + 1} of {pageCount} · {formatCount(current?.rowCount ?? 0)} rows total</span
						>
						<Button
							size="sm"
							variant="outline"
							disabled={page + 1 >= pageCount || pageBusy || running}
							onclick={() => changePage(page + 1)}
							aria-label="Next page">Next</Button
						>
					{:else if current?.truncated}
						<span class="chip chip-signal">
							first <span class="measured">{formatCount(current.rows.length)}</span> of
							<span class="measured">{formatCount(current.rowCount)}</span>
						</span>
					{:else if current?.columns.length}
						<span
							><span class="measured text-cool">{formatCount(current.rows.length)}</span> rows</span
						>
					{/if}
					<span class="measured text-cool">{formatDuration(output.elapsedMs)}</span>
				{/if}
			</div>
			{#if output && !running && !error && current?.columns.length}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button
								{...props}
								size="sm"
								variant="ghost"
								disabled={exporting}
								title="Export all rows of this result"
							>
								{#if exporting}<LoaderIcon class="animate-spin" />{:else}<DownloadIcon />{/if}
								Export
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="w-52">
						<DropdownMenu.Label class="text-xs font-normal text-muted-foreground">
							Save as file
						</DropdownMenu.Label>
						{#each EXPORT_FORMATS as format (format.value)}
							<DropdownMenu.Item onSelect={() => exportAs(format.value, 'file')}>
								{format.label}…
							</DropdownMenu.Item>
						{/each}
						<DropdownMenu.Separator />
						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger>Copy to clipboard</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent class="w-44">
								{#each EXPORT_FORMATS as format (format.value)}
									<DropdownMenu.Item onSelect={() => exportAs(format.value, 'clipboard')}>
										{format.label}
									</DropdownMenu.Item>
								{/each}
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>
						{#if !current.source}
							<DropdownMenu.Separator />
							<DropdownMenu.Label class="text-xs font-normal text-muted-foreground">
								SQL INSERT targets my_table: the result has no single source table.
							</DropdownMenu.Label>
						{/if}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		</div>
	{/if}
	{#if output && output.results.length > 1 && statements[index] && !error}
		<details class="shrink-0 border-b px-3 py-1.5 text-xs">
			<summary class="cursor-pointer text-muted-foreground hover:text-foreground"
				>Statement {index + 1}</summary
			>
			<SqlBlock
				sql={statements[index].text}
				class="max-h-32 overflow-auto py-2 text-xs whitespace-pre-wrap select-text"
			/>
		</details>
	{/if}

	{#if notices.length && !running}
		<ul
			class="max-h-32 shrink-0 overflow-auto border-b px-3 py-1.5 text-xs select-text"
			aria-label="Server messages"
		>
			{#each notices as notice, i (i)}
				<li class="whitespace-pre-wrap">
					<span
						class="font-medium {notice.severity === 'WARNING' ? 'text-signal-text' : 'text-cool'}"
						>{notice.severity}</span
					>
					{notice.message}
				</li>
			{/each}
		</ul>
	{/if}

	<div class="min-h-0 flex-1">
		{#if error && !running}
			<div
				class="m-3 max-w-3xl rounded-xl border border-[color-mix(in_oklab,var(--color-bad),transparent_55%)] bg-bad-soft p-4 select-text"
				role="alert"
			>
				<div class="flex items-start gap-2.5">
					<CircleAlertIcon class="mt-0.5 size-4 shrink-0 text-bad" />
					<p class="min-w-0 font-medium break-words whitespace-pre-wrap">
						{errorMessage(error)}
					</p>
				</div>
				{#if error.kind === 'postgres' && (error.detail || error.hint || error.code)}
					<dl
						class="mt-3 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 pl-6.5 text-[13px]"
					>
						{#if error.detail}
							<dt class="text-muted-foreground">Detail</dt>
							<dd class="text-ink-2">{error.detail}</dd>
						{/if}
						{#if error.hint}
							<dt class="text-muted-foreground">Hint</dt>
							<dd class="text-ink-2">{error.hint}</dd>
						{/if}
						{#if error.code}
							<dt class="text-muted-foreground">SQLSTATE</dt>
							<dd class="measured text-ink-2">{error.code}</dd>
						{/if}
					</dl>
				{/if}
			</div>
		{:else if current && current.columns.length}
			<ResultGrid
				columns={current.columns}
				rows={displayedRows}
				rowOffset={page * pageSize}
				source={current.source}
				{editTarget}
				{onSaved}
				onDirtyChange={(count) => {
					dirty = count;
					onDirtyChange?.(count);
				}}
			/>
		{:else if current}
			<div class="flex flex-col gap-1 p-6">
				{#if counts(index)}
					<p class="text-[13px] text-muted-foreground">{command ?? 'Statement done'}</p>
					<p class="flex items-baseline gap-2">
						<span class="measured text-3xl leading-none tracking-[-0.03em]"
							>{formatCount(current.rowCount)}</span
						>
						<span class="text-muted-foreground">rows affected</span>
					</p>
				{:else}
					<p class="text-[13px] text-muted-foreground">Statement done</p>
					<p class="text-xl leading-none">{commitRolledBack ? 'ROLLBACK' : command}</p>
					{#if commitRolledBack}
						<p class="mt-1 text-[13px] text-bad">
							The transaction had failed, so the server rolled it back instead of committing.
						</p>
					{/if}
				{/if}
			</div>
		{:else if !running}
			<div
				class="flex h-full flex-col items-center justify-center gap-3 px-6 text-[13px] text-muted-foreground"
			>
				<span
					class="mb-1 flex size-10 items-center justify-center rounded-xl border bg-chrome text-muted-foreground"
					aria-hidden="true"
				>
					<TableIcon class="size-5" />
				</span>
				<p class="text-sm text-ink-2">Run a query to see results</p>
				<div class="grid grid-cols-[max-content_max-content] items-center gap-x-3 gap-y-2">
					<kbd class="key justify-self-end">{shortcut('↵')}</kbd>
					<span>run the whole script</span>
					<kbd class="key justify-self-end">{shortcut('↵', true)}</kbd>
					<span>run the statement at the cursor</span>
				</div>
			</div>
		{/if}
	</div>
</div>
