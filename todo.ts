// Pure data extraction and option parsing for the opencode-smart-todo TUI plugin.
// Extraction mirrors OpenCode v2.5.1 builtin `opencode.sidebar.todo`
// (packages/tui/src/util/todo.ts + packages/tui/src/feature-plugins/sidebar/todo.tsx):
// take the last completed `todowrite` assistant tool part before the revert boundary.

export type TodoStatus = "pending" | "in_progress" | "completed" | "cancelled"

export interface TodoItem {
  content: string
  status: TodoStatus
}

export interface SmartTodoOptions {
  autoHide: boolean
  hideDelay: number
  showProgress: boolean
  collapsible: boolean
}

export const DEFAULT_OPTIONS: Readonly<SmartTodoOptions> = Object.freeze({
  autoHide: true,
  hideDelay: 2000,
  showProgress: true,
  collapsible: true,
})

const VALID_STATUS = new Set<string>(["pending", "in_progress", "completed", "cancelled"])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

/**
 * Normalize raw `todowrite` input.todos into valid items.
 * - array required, non-object entries dropped
 * - empty / non-string content dropped
 * - missing or unknown status falls back to "pending"
 */
export function parseTodos(input: unknown): TodoItem[] {
  if (!Array.isArray(input)) return []
  const out: TodoItem[] = []
  for (const raw of input) {
    if (!isRecord(raw)) continue
    if (typeof raw.content !== "string" || raw.content.length === 0) continue
    const status: TodoStatus =
      typeof raw.status === "string" && VALID_STATUS.has(raw.status)
        ? (raw.status as TodoStatus)
        : "pending"
    out.push({ content: raw.content, status })
  }
  return out
}

/**
 * Extract the latest todo list for a session from its message list.
 * Mirrors OpenCode v2.5.1: only assistant message tool parts named `todowrite`
 * with `state.status === "completed"` qualify, and messages at/after the revert
 * boundary (`revertMessageID`) are ignored.
 */
export function sessionTodos(
  messages: readonly unknown[] | undefined | null,
  revertMessageID?: string | null,
): TodoItem[] {
  if (!Array.isArray(messages) || messages.length === 0) return []

  let end = messages.length
  if (typeof revertMessageID === "string" && revertMessageID.length > 0) {
    const revertIndex = messages.findIndex(
      (message) => isRecord(message) && message.id === revertMessageID,
    )
    if (revertIndex !== -1) end = revertIndex
  }

  let todosInput: unknown
  for (let i = 0; i < end; i++) {
    const message = messages[i]
    if (!isRecord(message) || message.type !== "assistant" || !Array.isArray(message.content)) continue
    for (const part of message.content) {
      if (!isRecord(part)) continue
      if (part.type !== "tool" || part.name !== "todowrite") continue
      const state = part.state
      if (!isRecord(state) || state.status !== "completed") continue
      const input = state.input
      todosInput = isRecord(input) ? input.todos : undefined
    }
  }
  return parseTodos(todosInput)
}

export function countCompleted(todos: readonly TodoItem[]): number {
  let count = 0
  for (const todo of todos) if (todo.status === "completed") count += 1
  return count
}

export function hasActiveTodos(todos: readonly TodoItem[]): boolean {
  return todos.some((todo) => todo.status === "pending" || todo.status === "in_progress")
}

/**
 * Type-safe parsing of plugin `options` with defaults for every invalid value.
 */
export function parseOptions(input: unknown): SmartTodoOptions {
  const raw = isRecord(input) ? input : {}

  const autoHide = typeof raw.autoHide === "boolean" ? raw.autoHide : DEFAULT_OPTIONS.autoHide
  const hideDelay =
    isFiniteNumber(raw.hideDelay) && raw.hideDelay >= 0
      ? Math.floor(raw.hideDelay)
      : DEFAULT_OPTIONS.hideDelay
  const showProgress =
    typeof raw.showProgress === "boolean" ? raw.showProgress : DEFAULT_OPTIONS.showProgress
  const collapsible =
    typeof raw.collapsible === "boolean" ? raw.collapsible : DEFAULT_OPTIONS.collapsible

  return { autoHide, hideDelay, showProgress, collapsible }
}
