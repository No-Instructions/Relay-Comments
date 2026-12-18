import { EditorState } from "@codemirror/state";
import RelayCommentsPlugin from "src/main";
import { Notice } from "obsidian";

jest.mock("obsidian", () => {
	const { StateField } = jest.requireActual<typeof import("@codemirror/state")>("@codemirror/state");
	return {
		Plugin: class {}, Component: class {}, ItemView: class {}, Modal: class {}, PluginSettingTab: class {},
		Notice: jest.fn(), Platform: {}, requireApiVersion: () => false,
		editorInfoField: StateField.define({ create: () => ({ file: { path: "note.md" } }), update: (value) => value }),
		editorLivePreviewField: StateField.define({ create: () => true, update: (value) => value }),
	};
}, { virtual: true });

function fixture(text: string, nativeHighlight = false) {
	let state = EditorState.create({ doc: text });
	const editor = {
		getValue: () => state.doc.toString(),
		offsetToPos: (offset: number) => {
			const line = state.doc.lineAt(offset);
			return { line: line.number - 1, ch: offset - line.from };
		},
		replaceRange: jest.fn(),
	};
	const editorView = { dom: { isConnected: false } };
	const surface = { file: { path: "note.md" }, editor, editorView };
	const from = text.indexOf("target");
	const draft = { id: 1, filePath: "note.md", from, to: from + 6, selectedText: "target", nativeHighlight };
	const plugin = Object.assign(Object.create(RelayCommentsPlugin.prototype), {
		commentDraft: draft,
		commentDraftEditorView: editorView,
		findReviewEditorSurface: () => surface,
		findReviewEditorSurfaceByPath: () => surface,
		getCurrentReviewerIdentityAsync: async () => ({ name: "Reviewer", source: "local" }),
		refuseIfReadOnly: () => false,
		syncReadingModeBeforeEdit: () => {},
		syncReadingModeAfterEdit: () => {},
		formatAttachedCommentMarkup: (body: string) => `{>>${body}<<}`,
		refreshReviewSidebars: jest.fn(),
		clearCommentDraftAnchor: jest.fn(),
	});
	return { plugin, draft, editor, replaceDocument: (doc: string) => (state = EditorState.create({ doc })) };
}

test("saves a comment on the selected passage", async () => {
	const { plugin, editor } = fixture("- target and more");
	await plugin.commitCommentDraft("body");
	expect(editor.replaceRange).toHaveBeenCalledTimes(1);
});

test("keeps the draft when the editor's document was replaced without updating the draft", async () => {
	const { plugin, draft, editor, replaceDocument } = fixture("- target and more");
	replaceDocument("an unrelated note whose text sits where the draft's offsets point");
	await plugin.commitCommentDraft("body");
	expect(editor.replaceRange).not.toHaveBeenCalled();
	expect(plugin.commentDraft).toBe(draft);
	expect(Notice).toHaveBeenCalledWith("The commented text changed; select it again.");
});

test("saves a comment on an unchanged native highlight", async () => {
	const { plugin, editor } = fixture("==target==", true);
	await plugin.commitCommentDraft("body");
	expect(editor.replaceRange).toHaveBeenCalledTimes(1);
});

test("keeps the draft when a different native highlight sits at the draft's offsets", async () => {
	const { plugin, draft, editor, replaceDocument } = fixture("==target==", true);
	replaceDocument("==budget==");
	await plugin.commitCommentDraft("body");
	expect(editor.replaceRange).not.toHaveBeenCalled();
	expect(plugin.commentDraft).toBe(draft);
});
