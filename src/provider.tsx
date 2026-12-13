import React, {createContext, useContext, useState, useEffect, useMemo, useRef} from 'react';
import {useScript} from "./hooks";

// Define types
declare global {
	interface Window {
		VisitorQuery: any;
	}
}

type VisitorQueryState = {
	started: boolean;
	ended: boolean;
	errored?: boolean;
}

// Create context
type VisitorQueryContextType = VisitorQueryState & {
	isLoading: boolean;
};

const VisitorQueryContext = createContext<VisitorQueryContextType | null>(null);

// Provider props
export type VisitorQueryProviderProps = {
	apiKey: string;

	/**
	 * A unique identifier for the session. This is used in order to later
	 * pull results from the VisitorQuery API.
	 */
	sessionId: string;

	/**
	 * The endpoint to use for the VisitorQuery script. Useful in cases when
	 * you are using custom/vanity domains
	 */
	endpoint?: string;

	children?: React.ReactNode;

	/**
	 * A trigger that can be used to re-run the VisitorQuery script.
	 * This could be a route change or any other event that you want to use to
	 * re-initialize the VisitorQuery script.
	 */
	trigger?: string;
};

export function VisitorQueryProvider(
	{
		apiKey, sessionId, endpoint, children, trigger
	}: VisitorQueryProviderProps
) {
	const defaultEndpoint = 'main.check.visitorquery.com';

	// Load the client script
	const clientScript = useScript('https://cdn.visitorquery.com/visitorquery.js', {
		removeOnUnmount: false,
	});

	const [state, setState] = useState<VisitorQueryState>({
		started: false,
		ended  : false,
	});

	// The run that is current. The effect fires on mount and again when the script
	// status changes: when the script is already on the page (a remount, e.g. a new
	// session) both would start a check, and the duplicate request fails and reports
	// an error. A check runs once per key; callbacks of a superseded run are ignored.
	const runKey = useRef<string | null>(null);

	useEffect(() => {
		// Only run if script is loaded and VisitorQuery is available
		if (typeof window.VisitorQuery === "undefined") return;

		const key = JSON.stringify([apiKey, endpoint || defaultEndpoint, sessionId, trigger]);
		if (runKey.current === key) return;
		const fresh = runKey.current !== null;
		runKey.current = key;
		const current = () => runKey.current === key;
		if (fresh) setState({started: false, ended: false});

		window.VisitorQuery.run({
			ApiKey   : apiKey,
			Endpoint : endpoint || defaultEndpoint,
			SessionId: sessionId,
			onOpen   : () => {
				if (!current()) return;
				setState({
					started: true,
					ended  : false,
				});
			},
			onClose  : () => {
				if (!current()) return;
				setState({
					started: true,
					ended  : true,
				});
			},
			onError  : (err: Event) => {
				console.error(err);
				if (!current()) return;
				setState({
					started: true,
					ended  : true,
					errored: true,
				});
			}
		});
	}, [apiKey, endpoint, sessionId, clientScript, trigger]);

	// Create context value with memoization to prevent unnecessary renders
	const contextValue = useMemo(() => ({
		...state,
		isLoading: clientScript === "loading",
	}), [state, clientScript]);

	return (
		<VisitorQueryContext.Provider value={contextValue}>
			{children}
		</VisitorQueryContext.Provider>
	);
}

// Custom hook to use the context
export function useVisitorQuery() {
	const context = useContext(VisitorQueryContext);
	if (!context) {
		throw new Error("useVisitorQuery must be used within a VisitorQueryProvider");
	}
	return context;
}
