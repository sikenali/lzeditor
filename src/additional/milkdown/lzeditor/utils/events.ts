/// Window CustomEvent names linking global shortcuts to the mounted editor
/// without a direct import between the two.
export const TRIGGER_COMPLETION_EVENT = "lzeditor:trigger-completion";
export const TRIGGER_GRAMMAR_CHECK_EVENT = "lzeditor:trigger-grammar-check";
export const TOGGLE_FLOATING_CHAT_EVENT = "lzeditor:toggle-floating-chat";
export const TOGGLE_FIND_REPLACE_EVENT = "lzeditor:toggle-find-replace";
/** Edit › Replace… and Find Next. */
export const SHOW_REPLACE_EVENT = "lzeditor:show-replace";
export const FIND_NEXT_EVENT = "lzeditor:find-next";
/** Format › Link: a link around the selection. */
export const INSERT_LINK_EVENT = "lzeditor:insert-link";
/// detail: a sidebar tab's id - a plugin asked for it to be shown
/// (layout.showSidebarTab); the sidebar opens on it.
export const SHOW_SIDEBAR_TAB_EVENT = "lzeditor:show-sidebar-tab";
/// Closes the find bar: the iPhone's sidebar drawer opens over it.
export const CLOSE_FIND_REPLACE_EVENT = "lzeditor:close-find-replace";

/// detail: `{ paths, point }`, image files dropped on the window from a file
/// manager and where they landed; the editor on screen inserts them.
export const DROP_IMAGE_FILES_EVENT = "lzeditor:drop-image-files";

/// A saved conversation is waiting to be restored by the editor it is for.
export const RESTORE_CHAT_EVENT = "lzeditor:restore-chat";

/// detail: "undo", "redo", "cut", "copy", "paste" or "select-all". Native
/// predefined menu items have no id, so on Windows they come through here.
export const EDIT_ACTION_EVENT = "lzeditor:edit-action";

/// On the source editor's content, detail "undo", "redo" or "select-all": the
/// Edit menu asking CodeMirror for its own, whose history the system's
/// commands don't reach off macOS.
export const SOURCE_EDIT_EVENT = "lzeditor:source-edit";

/// detail: what to do with the writer's tracked changes in the document on screen.
export const TRACK_CHANGES_EVENT = "lzeditor:track-changes";
export type TrackChangesAction = "toggle" | "accept-all" | "reject-all";

/// detail: the block kind to insert at the cursor: "h1".."h6", "paragraph",
/// "bullet-list", "ordered-list", "task-list", "blockquote", "code-block",
/// "math-block", "rule" or "table".
export const INSERT_BLOCK_EVENT = "lzeditor:insert-block";
/** A folder inside the open one to show in the sidebar (detail: its path),
 *  as a double click on it does: a plugin's import going into what it made. */
export const SHOW_FOLDER_EVENT = "lzeditor:show-folder";
export const INSERT_BLOCK_KINDS: readonly string[] = [
  ...["h1", "h2", "h3", "h4", "h5", "h6", "paragraph"],
  ...["bullet-list", "ordered-list", "task-list", "blockquote"],
  ...["code-block", "math-block", "rule", "table"],
];

/// detail: "heading" | "bullet-list" | "ordered-list" | "blockquote"; these
/// toggle rather than only insert.
export const TOGGLE_BLOCK_EVENT = "lzeditor:toggle-block";

/// detail: "bold" | "italic" | "highlight": toggles the mark on the selection.
export const TOGGLE_MARK_EVENT = "lzeditor:toggle-mark";

/// detail: a TableAction ("row-below", "delete-column"…) for the table under the caret.
export const TABLE_ACTION_EVENT = "lzeditor:table-action";

/// detail: "width:auto" | "width:<percent>" | "delete", for the selected image.
export const IMAGE_ACTION_EVENT = "lzeditor:image-action";

/// Opens the editor's menu for the caret as an action sheet, standing in for
/// the right-click a phone doesn't have.
export const EDITOR_MORE_EVENT = "lzeditor:editor-more";

/// The AI of the tour's practice tab: "muted" keeps completion and the
/// grammar check quiet; "live" is the real thing, as outside the tour.
export type TourAi = "muted" | "live";

/// What the learner did in the tour's practice tab that a lesson waits for.
export type TourSignal =
  /** A completion suggestion was taken (Tab, or a tap on a phone). */
  | "completion-accepted"
  /** An AI revision was accepted or rejected, all of it decided. */
  | "revision-decided"
  /** A command ran from the command palette. */
  | "palette-command";

/// detail: a TourSignal.
export const TOUR_SIGNAL_EVENT = "lzeditor:tour-signal";

export function sendTourSignal(signal: TourSignal): void {
  window.dispatchEvent(
    new CustomEvent<TourSignal>(TOUR_SIGNAL_EVENT, { detail: signal }),
  );
}

/** Open a file in a new tab. detail: the absolute path, or an OpenFileInTab. */
export const OPEN_FILE_IN_TAB_EVENT = "lzeditor:open-file-in-tab";

/** A link into a file: the heading it names is scrolled to once it's on screen. */
export interface OpenFileInTab {
  path: string;
  anchor?: string;
  /** A link to a file of any type: one lzeditor can't show is offered to the
   *  system's app for it instead, after asking. */
  linked?: boolean;
}

/** Zen mode turned on/off (detail: boolean). */
export const ZEN_MODE_EVENT = "lzeditor:zen-mode";

/** A file was written from inside the window, not by its tab's save
 *  (detail: its path); open tabs of it check the disk. */
export const FILE_WRITTEN_EVENT = "lzeditor:file-written";

/** A tab took its file's new text from disk (detail: its path). */
export const FILE_RELOADED_EVENT = "lzeditor:file-reloaded";

/** Asks an editor window to open lzeditor AI's panel (a floating view's
 *  menu, from its own window). */
export const OPEN_AGENT_PANEL_EVENT = "open-agent-panel";
