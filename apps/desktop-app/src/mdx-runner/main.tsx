import { evaluate } from "@mdx-js/mdx";
import {
	type ComponentType,
	type ReactNode,
	StrictMode,
	useEffect,
	useMemo,
	useState,
} from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { createRoot } from "react-dom/client";
import remarkGfm from "remark-gfm";

interface RenderMessage {
	type: "render";
	source: string;
	dark: boolean;
}

/**
 * Stand-in for components the MDX file imports. Imports cannot be resolved in
 * the sandbox, so these render as a labelled block with their children.
 */
function MissingComponent({
	name,
	children,
}: {
	name: string;
	children?: ReactNode;
}) {
	return (
		<div className="mdx-component">
			<span className="mdx-component-name">&lt;{name}&gt;</span>
			{children}
		</div>
	);
}

/**
 * MDX resolves JSX tags through the `components` prop, which it spreads into a
 * plain object, so build that object from the tags found in the source. Only
 * upper-case (JSX) names get a fallback; Markdown elements keep defaults.
 */
function buildComponents(source: string) {
	const names = new Set<string>();
	for (const match of source.matchAll(/<([A-Z][\w]*)\b/g)) {
		names.add(match[1]);
	}
	const components: Record<
		string,
		ComponentType<{ children?: ReactNode }>
	> = {};
	for (const name of names) {
		const component = ({ children }: { children?: ReactNode }) => (
			<MissingComponent name={name}>{children}</MissingComponent>
		);
		component.displayName = `Missing(${name})`;
		components[name] = component;
	}
	return components;
}

/**
 * import/export lines cannot be resolved inside the sandbox, so drop them —
 * but only at module level, never inside fenced code blocks.
 */
function stripModuleSyntax(source: string) {
	let fence: string | null = null;
	const lines: string[] = [];
	for (const line of source.split("\n")) {
		const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})/);
		if (fenceMatch) {
			const marker = fenceMatch[1][0];
			if (fence === null) fence = marker;
			else if (marker === fence) fence = null;
			lines.push(line);
			continue;
		}
		if (fence === null && /^\s*(?:import|export)\b/.test(line)) continue;
		lines.push(line);
	}
	return lines.join("\n");
}

function App() {
	const [source, setSource] = useState<string>();
	const [dark, setDark] = useState(false);

	useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			const data = event.data as RenderMessage | undefined;
			if (data?.type !== "render") return;
			setSource(data.source);
			setDark(!!data.dark);
		};
		window.addEventListener("message", onMessage);
		window.parent.postMessage({ type: "mdx-ready" }, "*");
		return () => window.removeEventListener("message", onMessage);
	}, []);

	return <MdxDocument source={source} dark={dark} />;
}

function MdxDocument({ source, dark }: { source?: string; dark: boolean }) {
	const [Content, setContent] = useState<ComponentType<{
		components?: Record<string, ComponentType<{ children?: ReactNode }>>;
	}> | null>(null);
	const [error, setError] = useState<string | null>(null);
	const components = useMemo(() => buildComponents(source ?? ""), [source]);

	useEffect(() => {
		document.documentElement.dataset.dark = dark ? "true" : "false";
	}, [dark]);

	useEffect(() => {
		if (source === undefined) return;
		let canceled = false;
		setContent(null);
		setError(null);
		if (!source.trim()) return;

		evaluate(stripModuleSyntax(source), {
			...jsxRuntime,
			development: false,
			remarkPlugins: [remarkGfm],
		})
			.then((module) => {
				if (!canceled) setContent(() => module.default);
			})
			.catch((reason: unknown) => {
				if (!canceled)
					setError(reason instanceof Error ? reason.message : String(reason));
			});

		return () => {
			canceled = true;
		};
	}, [source]);

	if (error) {
		return (
			<div className="mdx-error" role="alert">
				{error}
			</div>
		);
	}

	if (source === undefined) {
		return <p className="mdx-status">Waiting for content…</p>;
	}

	if (!Content) {
		return <p className="mdx-status">Rendering MDX…</p>;
	}

	return (
		<div className="mdx-body">
			<Content components={components} />
		</div>
	);
}

createRoot(document.getElementById("root") as HTMLElement).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
