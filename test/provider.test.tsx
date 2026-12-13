// @vitest-environment jsdom
import React from "react";
import {act, cleanup, render} from "@testing-library/react";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {VisitorQueryProvider, useVisitorQuery} from "../src/provider.tsx";

const SRC = "https://cdn.visitorquery.com/visitorquery.js";

function Probe({onValue}: {onValue: (v: ReturnType<typeof useVisitorQuery>) => void}) {
	onValue(useVisitorQuery());
	return null;
}

describe("VisitorQueryProvider", () => {
	let run: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		run = vi.fn();
		window.VisitorQuery = {run};
	});

	afterEach(() => {
		cleanup();
		document.querySelectorAll("script").forEach(s => s.remove());
		delete (window as any).VisitorQuery;
	});

	it("runs once when the script is already loaded (remount, e.g. a new session)", async () => {
		const script = document.createElement("script");
		script.src = SRC;
		script.setAttribute("data-status", "ready");
		document.body.appendChild(script);

		await act(async () => {
			render(<VisitorQueryProvider apiKey="k" sessionId="s1"/>);
		});

		expect(run).toHaveBeenCalledTimes(1);
		expect(run.mock.calls[0][0].SessionId).toBe("s1");
	});

	it("runs again for a new session and ignores callbacks of the old run", async () => {
		const script = document.createElement("script");
		script.src = SRC;
		script.setAttribute("data-status", "ready");
		document.body.appendChild(script);

		const seen: ReturnType<typeof useVisitorQuery>[] = [];
		const onValue = (v: ReturnType<typeof useVisitorQuery>) => seen.push(v);
		let rerender!: (ui: React.ReactElement) => void;
		await act(async () => {
			({rerender} = render(<VisitorQueryProvider apiKey="k" sessionId="s1"><Probe onValue={onValue}/></VisitorQueryProvider>));
		});
		const first = run.mock.calls[0][0];
		await act(async () => first.onClose());
		expect(seen.at(-1)!.ended).toBe(true);

		await act(async () => {
			rerender(<VisitorQueryProvider apiKey="k" sessionId="s2"><Probe onValue={onValue}/></VisitorQueryProvider>);
		});
		expect(run).toHaveBeenCalledTimes(2);
		expect(seen.at(-1)!.ended).toBe(false);

		await act(async () => first.onError(new Event("error")));
		expect(seen.at(-1)!.errored).toBeFalsy();
	});
});
