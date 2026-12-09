<script lang="ts">
	import { shortcut } from '#lib/shortcut.js';
	import { onMount, tick } from 'svelte';
	import PlayIcon from '@lucide/svelte/icons/play';
	import TextCursorIcon from '@lucide/svelte/icons/text-cursor-input';
	import SquareIcon from '@lucide/svelte/icons/square';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import ServerIcon from '@lucide/svelte/icons/server';
	import LockIcon from '@lucide/svelte/icons/lock';
	import HistoryIcon from '@lucide/svelte/icons/history';
	import { history } from '#lib/state/history.svelte.js';
	import { toast } from 'svelte-sonner';
	import { errorMessage } from '#lib/api.js';
	import ListFilterIcon from '@lucide/svelte/icons/list-filter';
	import CodeIcon from '@lucide/svelte/icons/code';
	import SaveIcon from '@lucide/svelte/icons/save';
	import InfoIcon from '@lucide/svelte/icons/info';
	import { confirmation } from '#lib/state/confirm.svelte.js';
	import { importEditedViewSql, replaceViewSql, viewEditorContent } from '#lib/view-builder.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import * as Resizable from '#lib/components/ui/resizable/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import type { CompletionTable } from '#lib/api.js';
	import { runTarget, statementAt } from '#lib/sql-text.js';
	import { catalog } from '#lib/state/catalog.js';
	import { connections } from '#lib/state/connections.svelte.js';
	import type { QueryTab } from '#lib/state/tabs.svelte.js';
	import { buildSql, emptyModel } from '#lib/query-builder.js';
	import SqlEditor from './SqlEditor.svelte';
	import QueryBuilder from './builder/QueryBuilder.svelte';
	import ResultsPanel from './ResultsPanel.svelte';
	import ExplainPlan from './ExplainPlan.svelte';
	import SaveViewDialog from './SaveViewDialog.svelte';

	interface Props {
		tab: QueryTab;
	}

	let { tab }: Props = $props();

	let saveViewOpen = $state(false);
	let editor = $state<SqlEditor | null>(null);
	let databases = $state<string[]>([]);
	let completion = $state<CompletionTable[]>([]);
	let editorPane = $state<ReturnType<typeof Resizable.Pane> | null>(null);
	/** Editor height before the builder took more room, restored when it closes. */
	let sizeBeforeBuilder: number | null = null;

	const builder = $derived(tab.builder?.database === tab.database ? tab.builder.model : null);
	const builderDraft = $derived(builder ? (tab.builder?.sqlDraft ?? null) : null);

	function makeRoomForBuilder() {
		const size = editorPane?.getSize() ?? 100;
		if (size < 62) {
			sizeBeforeBuilder = size;
			editorPane?.resize(62);
		}
	}

	onMount(async () => {
		await tick();
		if (tab.builderOpen) makeRoomForBuilder();
	});

	async function toggleBuilder() {
		if (tab.builderOpen && (tab.creatingView || editingView || builderDraft !== null) && builder) {
			const sql = builderDraft ?? buildSql(builder).sql;
			if (sql) {
				openInEditor(sql);
				return;
			}
		}
		if (!tab.builderOpen && tab.viewSqlSnapshot !== null && tab.sql !== tab.viewSqlSnapshot) {
			const imported = importEditedViewSql(tab.sql, tab.viewSqlPrefix, completion, editingView);
			if (imported) {
				for (const table of imported.tables) {
					const previous = builder?.tables.find(
						(t) => t.schema === table.schema && t.name === table.name && t.alias === table.alias
					);
					if (previous) {
						table.x = previous.x;
						table.y = previous.y;
					}
				}
				tab.builder = { database: tab.database, model: imported };
				tab.viewSqlSnapshot = tab.sql;
			} else {
				const confirmed = await confirmation.ask({
					title: 'Discard SQL changes?',
					description:
						'The visual builder cannot include the SQL edits you made. Discard them to return to the visual editor.',
					confirmLabel: 'Discard SQL changes',
					destructive: true
				});
				if (!confirmed) return;
				tab.sql = tab.viewSqlSnapshot;
			}
		}
		if (tab.builderOpen && (tab.creatingView || editingView)) tab.viewSqlSnapshot = tab.sql;
		tab.builderOpen = !tab.builderOpen;
		if (tab.builderOpen) {
			if (!builder) tab.builder = { database: tab.database, model: emptyModel() };
			makeRoomForBuilder();
		} else closeBuilder();
	}

	function closeBuilder() {
		tab.builderOpen = false;
		if (sizeBeforeBuilder !== null) {
			editorPane?.resize(sizeBeforeBuilder);
			sizeBeforeBuilder = null;
		}
	}

	// A builder belongs to one database; switching starts a fresh one.
	$effect(() => {
		if (tab.builderOpen && !builder) tab.builder = { database: tab.database, model: emptyModel() };
	});

	const connection = $derived(connections.get(tab.connectionId));
	const isConnected = (id: string) => connections.status[id] === 'connected';
	/** Connected ones first: they switch at once, the others connect on pick. */
	const connectionChoices = $derived([
		...connections.list.filter((c) => isConnected(c.id)),
		...connections.list.filter((c) => !isConnected(c.id))
	]);
	let switching = $state(false);

	/** Run this tab on another connection, in that connection's default database. */
	async function switchConnection(id: string) {
		const target = connections.get(id);
		if (!target || id === tab.connectionId) return;
		switching = true;
		try {
			if (!isConnected(id)) await connections.connect(id);
			tab.connectionId = id;
			tab.database = connections.info[id]?.database ?? target.database;
		} catch (e) {
			toast.error(`${target.name}: ${errorMessage(e)}`);
		} finally {
			switching = false;
		}
	}
	const editingView = $derived(tab.editingView?.database === tab.database ? tab.editingView : null);

	const rowLimitLabel = (n: string) => Number(n).toLocaleString('en-US');
	const quietTrigger =
		'h-7 gap-1.5 border-transparent bg-transparent text-[13px] shadow-none hover:bg-hover dark:bg-transparent dark:hover:bg-hover data-[state=open]:bg-hover';

	// The cleanups drop answers for a connection or database the tab has moved away from.
	$effect(() => {
		const { connectionId, database } = tab;
		let current = true;
		catalog.databases(connectionId).then(
			(list) => {
				if (current) databases = list;
			},
			() => {
				if (current) databases = [database];
			}
		);
		return () => {
			current = false;
		};
	});

	$effect(() => {
		const { connectionId, database } = tab;
		let current = true;
		completion = [];
		catalog.completionTables(connectionId, database).then(
			(tables) => {
				if (current) completion = tables;
			},
			() => {
				if (current) completion = [];
			}
		);
		return () => {
			current = false;
		};
	});

	async function run(text: string, from: number, inEditor = true) {
		editor?.markError(null);
		await tab.execute(text, from, inEditor);
		editor?.markError(tab.errorOffset);
	}

	function execute(scope: 'script' | 'statement') {
		if (tab.running || !editor) return;
		const target = runTarget(tab.sql, editor.selection(), editor.cursor(), scope);
		if (target) void run(target.text, target.from);
	}

	function explain() {
		if (tab.running || !editor) return;
		const text =
			tab.builderOpen && builder
				? (builderDraft ?? buildSql(builder).sql)
				: (editor.selection()?.text ?? statementAt(tab.sql, editor.cursor())?.text);
		if (text) void tab.explain(text);
	}

	function runBuilt(sql: string) {
		void run(sql, 0, false);
	}

	function openInEditor(sql: string) {
		const text = editingView
			? replaceViewSql(editingView.schema, editingView.name, editingView.details, sql)
			: sql;
		const { prefix, sql: editorSql } = viewEditorContent(
			tab.sql,
			tab.viewSqlSnapshot,
			tab.viewSqlPrefix,
			text
		);
		tab.sql = editorSql;
		tab.viewSqlPrefix = prefix;
		tab.viewSqlSnapshot = tab.sql;
		if (builderDraft !== null && builder) {
			const original = buildSql(builder).sql;
			tab.viewSqlSnapshot = `${prefix}${editingView && original ? replaceViewSql(editingView.schema, editingView.name, editingView.details, original) : original}\n`;
			if (tab.builder) tab.builder.sqlDraft = null;
		}
		if (editingView) {
			tab.viewNotice =
				'You are editing the view as SQL. Run the statement to apply changes, or return to the visual editor for supported queries.';
		}
		closeBuilder();
	}

	async function rerun() {
		editor?.markError(null);
		await tab.rerun();
		editor?.markError(tab.errorOffset);
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<!-- A container: labels fold into icons when the AI panel or a narrow window squeezes it. -->
	<div class="@container flex h-11 shrink-0 items-center gap-1 overflow-hidden px-2">
		<!-- Shrinks first, so the run controls on the right always stay visible. -->
		<div class="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
			{#if tab.creatingView || editingView}
				<span
					class="max-w-48 truncate pr-2 text-[13px] font-medium"
					title={editingView
						? `${editingView.schema}.${editingView.name}`
						: `New view in ${tab.viewSchema}`}
				>
					{editingView
						? `View · ${editingView.schema}.${editingView.name}`
						: `New view · ${tab.viewSchema}`}
				</span>
			{/if}
			<!-- Another connection or database means another session, which would drop the transaction. -->
			<Select.Root
				type="single"
				value={tab.connectionId}
				onValueChange={(id) => void switchConnection(id)}
				disabled={tab.running ||
					switching ||
					tab.transaction !== 'idle' ||
					!!tab.creatingView ||
					!!editingView}
			>
				<Select.Trigger size="sm" class={quietTrigger} aria-label="Connection">
					<ServerIcon
						class="size-3.5 text-muted-foreground"
						style={connection?.color ? `color: ${connection.color}` : ''}
					/>
					<span class="max-w-24 truncate font-medium @4xl:max-w-40"
						>{connection?.name ?? 'No connection'}</span
					>
					{#if connection?.readOnly}
						<LockIcon class="size-3 text-muted-foreground" aria-label="read-only" />
					{/if}
				</Select.Trigger>
				<Select.Content class="max-h-80">
					{#each connectionChoices as c, i (c.id)}
						{#if i > 0 && isConnected(connectionChoices[i - 1].id) && !isConnected(c.id)}
							<Select.Separator />
						{/if}
						<Select.Item value={c.id} label={c.name}>
							<ServerIcon class="size-3.5" style={c.color ? `color: ${c.color}` : ''} />
							<span class="truncate">{c.name}</span>
							{#if !isConnected(c.id)}
								<span class="ml-auto pl-3 text-xs text-muted-foreground">connect</span>
							{/if}
						</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
			<span class="text-muted-foreground/60" aria-hidden="true">/</span>
			<Select.Root
				type="single"
				bind:value={tab.database}
				disabled={tab.running || switching || tab.transaction !== 'idle'}
			>
				<Select.Trigger size="sm" class={quietTrigger} aria-label="Database">
					<DatabaseIcon class="size-3.5 text-muted-foreground" />
					<span class="font-medium">{tab.database}</span>
				</Select.Trigger>
				<Select.Content>
					{#each databases as db (db)}
						<Select.Item value={db} label={db} />
					{/each}
				</Select.Content>
			</Select.Root>
			<Select.Root
				type="single"
				value={String(tab.maxRows)}
				onValueChange={(v) => (tab.maxRows = Number(v))}
			>
				<Select.Trigger size="sm" class={quietTrigger} aria-label="Row limit">
					<span class="hidden text-muted-foreground @2xl:inline">Limit</span>
					<span class="measured">{rowLimitLabel(String(tab.maxRows))}</span>
				</Select.Trigger>
				<Select.Content>
					{#each ['100', '1000', '10000', '100000'] as n (n)}
						<Select.Item value={n} label={`${rowLimitLabel(n)} rows`} />
					{/each}
				</Select.Content>
			</Select.Root>

			<Button
				size="sm"
				variant="ghost"
				class="h-7 text-[13px]"
				title="Query history ({shortcut('H', true)})"
				aria-label="Query history"
				onclick={() => history.show(tab.connectionId)}
			>
				<HistoryIcon /> <span class="hidden @5xl:inline">History</span>
			</Button>
		</div>

		<div class="flex shrink-0 items-center gap-1.5">
			{#if tab.creatingView || editingView}
				<div
					class="flex items-center gap-0.5 rounded-lg border bg-work p-0.5"
					role="group"
					aria-label="View editor mode"
				>
					<Button
						size="sm"
						variant={tab.builderOpen ? 'secondary' : 'ghost'}
						aria-pressed={tab.builderOpen}
						onclick={() => {
							if (!tab.builderOpen) void toggleBuilder();
						}}
					>
						<ListFilterIcon /> Visual editor
					</Button>
					<Button
						size="sm"
						variant={!tab.builderOpen ? 'secondary' : 'ghost'}
						aria-pressed={!tab.builderOpen}
						onclick={() => {
							if (tab.builderOpen) void toggleBuilder();
						}}
					>
						<CodeIcon /> SQL editor
					</Button>
				</div>
			{:else}
				<Button
					size="sm"
					variant={tab.builderOpen ? 'secondary' : 'ghost'}
					aria-pressed={tab.builderOpen}
					disabled={!!tab.viewNotice && !builder}
					title="Query builder"
					aria-label="Query builder"
					onclick={toggleBuilder}
				>
					<ListFilterIcon />
					<span class="hidden @5xl:inline">Query builder</span>
				</Button>
			{/if}
			{#if tab.builderOpen && builder}
				{@const built = buildSql(builder)}
				<Button
					size="sm"
					variant="outline"
					disabled={builderDraft !== null ||
						!built.sql ||
						tab.running ||
						(connection?.readOnly ?? true)}
					title={builderDraft !== null
						? 'Apply or discard the SQL edits first'
						: !built.sql
							? 'Add a table and complete the query first'
							: connection?.readOnly
								? 'Read-only connection'
								: 'Review the view SQL'}
					onclick={() => (saveViewOpen = true)}
				>
					<SaveIcon />
					{editingView ? 'Save view' : tab.creatingView ? 'Create view' : 'Save as view'}
				</Button>
			{/if}
			{#if tab.transaction === 'idle'}
				<Button
					size="sm"
					variant="ghost"
					disabled={tab.running}
					title="Start a transaction: nothing is saved until you commit"
					onclick={() => run('BEGIN', 0, false)}>Begin</Button
				>
			{/if}
			<Button size="sm" variant="ghost" disabled={tab.running} onclick={explain}>Explain</Button>
			{#if tab.running}
				<Button size="sm" variant="ghost" class="text-bad" onclick={() => tab.cancel()}>
					<SquareIcon /> Stop
				</Button>
			{/if}
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							size="sm"
							variant="ghost"
							disabled={tab.running || tab.builderOpen}
							aria-label="Run statement"
							onclick={() => execute('statement')}
						>
							<TextCursorIcon /> <span class="hidden @4xl:inline">Run statement</span>
						</Button>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content
					>Run the statement at the cursor <kbd class="key">{shortcut('↵', true)}</kbd
					></Tooltip.Content
				>
			</Tooltip.Root>
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							size="sm"
							class="pr-1.5"
							disabled={tab.running}
							onclick={() => {
								if (tab.builderOpen && builder) {
									const sql = builderDraft ?? buildSql(builder).sql;
									if (sql) runBuilt(sql);
								} else void execute('script');
							}}
						>
							<PlayIcon class="fill-current" />
							{tab.builderOpen ? 'Preview' : 'Run'}
							<kbd
								class="ml-1 hidden rounded-[4px] bg-primary-foreground/15 px-1 text-[11px] leading-4 font-normal @3xl:inline"
								>{shortcut('↵')}</kbd
							>
						</Button>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content
					>{tab.builderOpen
						? 'Run the built query'
						: 'Run the selection or the whole script'}</Tooltip.Content
				>
			</Tooltip.Root>
		</div>
	</div>

	{#if tab.transaction !== 'idle'}
		{@const failed = tab.transaction === 'failed'}
		<div
			class="flex shrink-0 items-center gap-2 border-t border-b px-3 py-1.5 text-xs text-ink-2 {failed
				? 'bg-bad-soft'
				: 'bg-signal-soft'}"
			role="status"
		>
			<InfoIcon class="size-4 shrink-0 {failed ? 'text-bad' : 'text-signal-text'}" />
			<span>
				{#if failed}
					<strong class="font-medium">Transaction failed.</strong> Roll back to continue; none of its
					changes can be saved.
				{:else}
					<strong class="font-medium">Transaction open.</strong> Changes are not saved until you commit.
				{/if}
			</span>
			<div class="ml-auto flex shrink-0 gap-1.5">
				<Button
					size="sm"
					variant="outline"
					disabled={tab.running}
					onclick={() => run('ROLLBACK', 0, false)}>Rollback</Button
				>
				{#if !failed}
					<Button size="sm" disabled={tab.running} onclick={() => run('COMMIT', 0, false)}
						>Commit</Button
					>
				{/if}
			</div>
		</div>
	{/if}
	{#if tab.viewNotice && !tab.builderOpen}
		<div
			class="flex shrink-0 items-start gap-2 border-t border-b bg-signal-soft px-3 py-2 text-xs text-ink-2"
			role="status"
		>
			<InfoIcon class="mt-0.5 size-4 shrink-0 text-signal-text" /><span>{tab.viewNotice}</span>
		</div>
	{/if}
	<Resizable.PaneGroup direction="vertical" autoSaveId="guckpg.query" class="min-h-0 flex-1">
		<Resizable.Pane bind:this={editorPane} defaultSize={45} minSize={10}>
			<div class="h-full" class:hidden={tab.builderOpen}>
				<SqlEditor
					bind:this={editor}
					bind:value={tab.sql}
					{completion}
					onRun={() => execute('script')}
					onRunStatement={() => execute('statement')}
				/>
			</div>
			{#if tab.builderOpen && builder}
				<QueryBuilder
					model={builder}
					bind:draft={
						() => builderDraft,
						(value) => {
							if (tab.builder) tab.builder.sqlDraft = value;
						}
					}
					connectionId={tab.connectionId}
					database={tab.database}
					tables={completion}
					running={tab.running}
					onrun={runBuilt}
					onopen={openInEditor}
				/>
			{/if}
		</Resizable.Pane>
		<Resizable.Handle />
		<Resizable.Pane defaultSize={55} minSize={10}>
			{#if tab.plan !== null}
				<ExplainPlan value={tab.plan} />
			{:else}
				<ResultsPanel
					tabId={tab.id}
					running={tab.running}
					output={tab.output}
					error={tab.error}
					sql={tab.resultSql}
					notices={tab.notices}
					ranInFailed={tab.ranInFailed}
					editTarget={connection
						? {
								connectionId: tab.connectionId,
								database: tab.database,
								readOnly: connection.readOnly
							}
						: null}
					onSaved={rerun}
					onDirtyChange={(n) => (tab.dirty = n)}
				/>
			{/if}
		</Resizable.Pane>
	</Resizable.PaneGroup>
</div>

{#if builder && saveViewOpen}
	{@const built = buildSql(builder)}
	<SaveViewDialog
		bind:open={saveViewOpen}
		connectionId={tab.connectionId}
		database={tab.database}
		query={built.sql}
		problems={built.problems}
		defaultSchema={tab.viewSchema}
		{editingView}
		onCreated={(schema, name, details) => {
			tab.creatingView = false;
			if (details) {
				tab.title = `View: ${name}`;
				tab.editingView = { database: tab.database, schema, name, details };
			}
		}}
	/>
{/if}
