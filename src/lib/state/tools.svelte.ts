/**
 * The connection-wide dialogs (backup, schema compare, sessions). One owner, so the
 * top bar and the sidebar's context menus open the same dialog for any database.
 */
export type ToolKind = 'backup' | 'compare' | 'sessions';

export interface ToolTarget {
	kind: ToolKind;
	connectionId: string;
	database: string;
}

class Tools {
	current = $state<ToolTarget | null>(null);

	open(kind: ToolKind, connectionId: string, database: string) {
		this.current = { kind, connectionId, database };
	}

	close() {
		this.current = null;
	}
}

export const tools = new Tools();
