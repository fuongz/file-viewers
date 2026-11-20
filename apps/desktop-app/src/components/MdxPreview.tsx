import { useCallback, useEffect, useRef, useState } from "react";
import runnerStyles from "../mdx-runner/styles.css?raw";

interface MdxPreviewProps {
	content: string;
	isDark: boolean;
}

function buildDocument(runnerCode: string) {
	// Keep the inline script from terminating the <script> element early.
	const code = runnerCode.replace(/<\/script/gi, "<\\/script");
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;" />
<style>${runnerStyles}</style>
</head>
<body>
<div id="root"></div>
<script>${code}</script>
</body>
</html>`;
}

/**
 * Renders MDX inside a sandboxed, opaque-origin iframe built from srcdoc.
 * The frame cannot reach Tauri IPC, app cookies or the parent DOM; it only
 * receives the source over postMessage.
 */
export function MdxPreview({ content, isDark }: MdxPreviewProps) {
	const frameRef = useRef<HTMLIFrameElement>(null);
	const [ready, setReady] = useState(false);
	const [doc, setDoc] = useState<string>();

	useEffect(() => {
		let canceled = false;
		import("virtual:mdx-runner").then(({ default: runnerCode }) => {
			if (!canceled) setDoc(buildDocument(runnerCode));
		});
		return () => {
			canceled = true;
		};
	}, []);

	const post = useCallback(() => {
		frameRef.current?.contentWindow?.postMessage(
			{ type: "render", source: content, dark: isDark },
			"*",
		);
	}, [content, isDark]);

	useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			const data = event.data as { type?: string } | undefined;
			if (
				data?.type === "mdx-ready" &&
				event.source === frameRef.current?.contentWindow
			) {
				setReady(true);
			}
		};
		window.addEventListener("message", onMessage);
		return () => window.removeEventListener("message", onMessage);
	}, []);

	useEffect(() => {
		if (ready) post();
	}, [ready, post]);

	if (!doc) {
		return (
			<p className="p-3 text-sm text-muted-foreground">
				Preparing MDX preview…
			</p>
		);
	}

	return (
		<iframe
			ref={frameRef}
			title="MDX preview"
			sandbox="allow-scripts"
			srcDoc={doc}
			className="h-full w-full border-0 bg-transparent"
		/>
	);
}
