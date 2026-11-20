import { useCallback, useEffect, useRef, useState } from "react";

interface MdxPreviewProps {
	content: string;
	isDark: boolean;
}

/**
 * Renders MDX inside a sandboxed iframe. The frame cannot access the app,
 * Tauri IPC or its cookies; it only receives the source via postMessage.
 */
export function MdxPreview({ content, isDark }: MdxPreviewProps) {
	const frameRef = useRef<HTMLIFrameElement>(null);
	const [ready, setReady] = useState(false);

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

	return (
		<iframe
			ref={frameRef}
			title="MDX preview"
			sandbox="allow-scripts"
			src="/mdx-runner.html"
			className="h-full w-full border-0 bg-transparent"
		/>
	);
}
