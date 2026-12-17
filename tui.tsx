/** @jsxImportSource @opentui/solid */

import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import { TextAttributes } from "@opentui/core"
import {
  countCompleted,
  hasActiveTodos,
  parseOptions,
  sessionTodos,
  type SmartTodoOptions,
  type TodoItem,
  type TodoStatus,
} from "./todo.ts"

// Minimal structural view of the OpenCode v2.5.1 TUI plugin context.
// Only the fields used by this plugin are described; runtime host provides them.
interface TuiSlotProps {
  readonly sessionID?: string
}

interface TuiContext {
  readonly options?: Readonly<Record<string, unknown>>
  readonly theme?: any
  readonly data: {
    readonly session: {
      readonly get: (sessionID: string) => any
      readonly message: {
        readonly list: (sessionID: string) => readonly any[] | undefined
      }
    }
  }
  readonly ui: {
    readonly slot: (claim: {
      readonly append: "sidebar.content"
      readonly render: (props: TuiSlotProps) => any
    }) => (() => void) | void
  }
}

function marker(status: TodoStatus): string {
  if (status === "in_progress") return "[•]"
  if (status === "completed") return "[✓]"
  if (status === "cancelled") return "[-]"
  return "[ ]"
}

function todoColor(theme: any, status: TodoStatus): any {
  const text = theme?.text
  if (status === "in_progress") return text?.feedback?.warning?.base ?? text?.muted
  if (status === "completed") return text?.feedback?.success?.base ?? text?.muted
  if (status === "cancelled") return text?.faint ?? text?.muted
  return text?.muted
}

function SmartTodoView(props: {
  context: TuiContext
  options: SmartTodoOptions
  sessionID: string
}) {
  const opts = props.options
  const theme = () => (props.context.theme ?? {}) as any

  const messages = createMemo(() =>
    props.sessionID ? (props.context.data.session.message.list(props.sessionID) ?? []) : [],
  )
  const session = createMemo(() =>
    props.sessionID ? props.context.data.session.get(props.sessionID) : undefined,
  )
  const todos = createMemo(
    () => sessionTodos(messages(), session()?.revert?.messageID as string | undefined),
    [] as TodoItem[],
  )

  const total = () => todos().length
  const completed = () => countCompleted(todos())
  const isActive = (todos: readonly TodoItem[]) => hasActiveTodos(todos)

  // Initial visibility: a session that loads with only finished/cancelled todos
  // (or no todos) stays hidden without a flash or a 2s wait.
  const [visible, setVisible] = createSignal(
    total() > 0 && (!opts.autoHide || isActive(todos())),
  )
  const [collapsed, setCollapsed] = createSignal(false)

  let lastSessionID: string | undefined
  let hideTimer: ReturnType<typeof setTimeout> | undefined
  let hideGeneration = 0

  const clearHideTimer = () => {
    hideGeneration += 1
    if (hideTimer !== undefined) {
      clearTimeout(hideTimer)
      hideTimer = undefined
    }
  }

  createEffect(() => {
    const sid = props.sessionID
    const list = todos()
    const sessionChanged = sid !== lastSessionID
    lastSessionID = sid
    if (sessionChanged) setCollapsed(false)

    const anyTodos = list.length > 0
    const active = isActive(list)

    if (!opts.autoHide) {
      clearHideTimer()
      if (anyTodos && !visible()) setCollapsed(false)
      setVisible(anyTodos)
      return
    }

    if (!anyTodos) {
      clearHideTimer()
      setVisible(false)
      return
    }

    if (active) {
      // Active work (re)appeared: cancel any countdown and show immediately.
      clearHideTimer()
      // A hidden panel that comes back for new tasks starts expanded.
      if (!visible()) setCollapsed(false)
      setVisible(true)
      return
    }

    // No pending / in_progress tasks, but completed or cancelled tasks exist.
    if (sessionChanged) {
      // First load (or session switch) already in the finished state: hide at once.
      clearHideTimer()
      setVisible(false)
      return
    }

    if (!visible()) {
      // Already hidden, do not schedule anything.
      clearHideTimer()
      return
    }

    if (hideTimer !== undefined) return // countdown already running

    if (opts.hideDelay <= 0) {
      clearHideTimer()
      setVisible(false)
      return
    }

    const generation = hideGeneration
    hideTimer = setTimeout(() => {
      if (generation !== hideGeneration) return
      hideTimer = undefined
      // Re-check current state so a stale timer can never hide active work.
      if (!isActive(todos())) setVisible(false)
    }, opts.hideDelay)
  })

  onCleanup(() => {
    clearHideTimer()
  })

  const toggleCollapsed = () => {
    if (!opts.collapsible) return
    setCollapsed((value) => !value)
  }

  return (
    <Show when={visible() && total() > 0}>
      <box flexDirection="column" flexShrink={0} gap={0}>
        <text
          flexShrink={0}
          height={1}
          wrapMode="none"
          truncate
          selectable={false}
          onMouseUp={toggleCollapsed}
        >
          <span style={{ fg: theme()?.text?.base ?? theme()?.text?.muted }}>
            {opts.collapsible ? (collapsed() ? "▶ Todo" : "▼ Todo") : "Todo"}
          </span>
          <Show when={opts.showProgress}>
            <span style={{ fg: theme()?.text?.muted }}>{`  ${completed()}/${total()}`}</span>
          </Show>
        </text>
        <Show when={!collapsed()}>
          <box flexDirection="column" flexShrink={0} gap={0}>
            <For each={todos()}>
              {(todo) => (
                <box flexDirection="row" gap={0} flexShrink={0}>
                  <text
                    flexShrink={0}
                    wrapMode="none"
                    fg={todoColor(theme(), todo.status)}
                    attributes={
                      todo.status === "cancelled"
                        ? TextAttributes.STRIKETHROUGH
                        : undefined
                    }
                  >
                    {`${marker(todo.status)} `}
                  </text>
                  <text
                    flexGrow={1}
                    minWidth={0}
                    wrapMode="word"
                    fg={todoColor(theme(), todo.status)}
                    attributes={
                      todo.status === "cancelled"
                        ? TextAttributes.STRIKETHROUGH
                        : undefined
                    }
                  >
                    {todo.content}
                  </text>
                </box>
              )}
            </For>
          </box>
        </Show>
      </box>
    </Show>
  )
}

export default {
  id: "local.sidebar.smart-todo",
  setup(context: TuiContext) {
    const options = parseOptions(context.options)
    const removeSlot = context.ui.slot({
      append: "sidebar.content",
      render: (props: TuiSlotProps) => (
        <SmartTodoView
          context={context}
          options={options}
          sessionID={typeof props?.sessionID === "string" ? props.sessionID : ""}
        />
      ),
    })
    return () => {
      if (typeof removeSlot === "function") removeSlot()
    }
  },
}
