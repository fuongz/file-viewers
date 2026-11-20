import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect } from "react";
import { EXT_TO_FORMAT } from "../constants";
import { useAppStore } from "../store";

export function useDragDrop(
	loadFile: (path: string, options: { previewOnly: boolean }) => Promise<void>,
) {
	const setIsDragOver = useAppStore((s) => s.setIsDragOver);

	useEffect(() => {
		let cancelled = false;
		let unlisten: (() => void) | null = null;
		getCurrentWebview()
			.onDragDropEvent(async (event) => {
				const { type } = event.payload;
				if (type === "enter" || type === "over") {
					setIsDragOver(true);
				} else if (type === "drop") {
					setIsDragOver(false);
					const paths = event.payload.paths.filter((path) => {
						const ext = path.split(".").pop()?.toLowerCase() ?? "";
						return Boolean(EXT_TO_FORMAT[ext]);
					});
					for (const path of paths) {
						await loadFile(path, { previewOnly: true });
					}
				} else {
					setIsDragOver(false);
				}
			})
			.then((fn) => {
				if (cancelled) fn();
				else unlisten = fn;
			});
		return () => {
			cancelled = true;
			unlisten?.();
		};
	}, [loadFile, setIsDragOver]);
}
