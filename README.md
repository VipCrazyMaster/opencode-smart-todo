> [!IMPORTANT]
> **已迁移 / Moved:** 本仓库已停止维护并归档，后续开发、发布与问题反馈统一迁移到 [opencode-plugin-suite](https://github.com/VipCrazyMaster/opencode-plugin-suite) 的 `packages/smart-todo`。
> This repository is retired and archived; active development moved to [https://github.com/VipCrazyMaster/opencode-plugin-suite](https://github.com/VipCrazyMaster/opencode-plugin-suite) under `packages/smart-todo`.

# opencode-smart-todo

OpenCode 2.x TUI 本地插件：在侧边栏显示当前会话的 Todo 列表，带完成进度、折叠/展开与**全部完成后自动隐藏**；展开时完整显示全部任务，不做条数/高度裁剪，也不新增插件专用滚动条。

适用于 OpenCode v2 插件协议（已在 `v2.5.1` 验证）。

## 特性

- 数据完全复用 OpenCode 原生 `todowrite`：读取会话消息中 revert 边界之前最后一次成功执行的 `todowrite` 任务列表，不轮询、不直接读数据库。
- 侧边栏 `sidebar.content` 插槽、`append` 放置；当排在 OMO-Slim 之后时显示在其下方（见下方安装顺序）。
- 标题行显示 `▼ Todo  <completed>/<total>`，点击可折叠/展开（`▶` 表示折叠）。
- 状态展示：

  | 状态 | 标记 | 颜色 |
  | --- | --- | --- |
  | pending | `[ ]` | 主题 muted |
  | in_progress | `[•]` | 主题 warning |
  | completed | `[✓]` | 主题 success |
  | cancelled | `[-]` | 主题 faint + 删除线 |

- 自动隐藏：
  - 存在 `pending` / `in_progress` 任务时显示。
  - 所有任务变为 `completed` / `cancelled` 后等待 `hideDelay` 毫秒（默认 2000）自动隐藏。
  - 倒计时期间出现新的活跃任务会立即取消隐藏并显示。
  - 首次加载或切换到已经全部完成的会话时直接隐藏，不闪现。
  - 会话切换或从隐藏重新显示时重置折叠状态为展开。
- 展开态用普通纵向布局完整渲染全部任务（`wrapMode="word"` 自动换行），无条数截断、无内部滚动条。
- 所有 `options` 做类型校验，无效值回退默认值。

## 安装

本插件按 OpenCode 本地 TUI 插件目录加载，无需 `npm install`（运行时依赖由宿主提供：`solid-js`、`@opentui/core`、`@opentui/solid/jsx-runtime`）。

```bash
git clone https://github.com/VipCrazyMaster/opencode-smart-todo.git ~/dev/opencode-smart-todo
```

编辑 `~/.config/opencode/cli.json` 的 `plugins` 数组：

1. 禁用内置 Todo：加入 `"-opencode.sidebar.todo"`。
2. 在数组末尾加入（使用你的实际绝对路径）：

```json
{
  "plugins": [
    "-opencode.sidebar.context",
    "-opencode.sidebar.todo",
    "@streetturtle/opencode-context-progress",
    {
      "package": "/Users/you/dev/opencode-smart-todo",
      "options": {
        "autoHide": true,
        "hideDelay": 2000,
        "showProgress": true,
        "collapsible": true
      }
    }
  ]
}
```

保留你已有的其他插件条目。OpenCode v2.5.1 的加载顺序为：内置插件 → 自动发现插件 → 服务端插件（如 OMO-Slim）→ `cli.json.plugins` 条目；因此把本插件放在 `cli.json.plugins` 中会排在 OMO-Slim 下方。保存后 OpenCode 会热重载；若界面未刷新，重启 OpenCode TUI 即可。

## 选项

| 选项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `autoHide` | boolean | `true` | 无活跃任务后自动隐藏 |
| `hideDelay` | number (ms, ≥0) | `2000` | 无活跃任务后的延迟隐藏时间 |
| `showProgress` | boolean | `true` | 标题行显示 `<completed>/<total>` |
| `collapsible` | boolean | `true` | 标题可点击折叠/展开 |

> 旧版本曾提供 `maxVisibleItems` / `maxHeightRatio` 与滚动列表，现已移除；这两个键会被忽略。

## 行为说明

- 插件只读 `context.data.session.message.list(sessionID)` 与 `context.data.session.get(sessionID)`，跟随会话内容响应式更新。
- 插件不新增自己的滚动条；但侧边栏内容本身位于宿主 OpenCode 的 `sidebar.content` 滚动容器内。任务很多、终端较矮时，宿主侧栏仍可能出现自身的竖向滚动条（`cli.json` 的 `session.scrollbar:false` 只控制聊天区，不控制侧边栏）。
- 插件不修改 OpenCode 二进制、源码、npm 缓存、OMO-Slim 或其他插件。

## 兼容性

- 面向 OpenCode `v2.5.1`，TUI 插件 v2 协议：`{ id, setup(context) }` + `context.ui.slot({ append: "sidebar.content", ... })`。
- 数据提取对齐 `packages/tui/src/util/todo.ts` 与 `packages/tui/src/feature-plugins/sidebar/todo.tsx`。
- 若未来 OpenCode 改变 TUI 插件 API 或会话消息结构，需要同步适配。

## 开发与校验

```bash
# 语法/打包校验（宿主运行时依赖标记为 external）
bun build ./tui.tsx --outdir /tmp/opencode-smart-todo-build \
  --external solid-js --external @opentui/core --external @opentui/solid

# 配置 JSON 校验
node -e "JSON.parse(require('fs').readFileSync('/Users/you/.config/opencode/cli.json','utf8'))"
```

目录结构：

```text
tui.tsx      插件入口、插槽注册与 Todo UI
todo.ts      纯函数：任务提取、选项解析、计数
package.json 本地插件 package 元数据（exports["./tui"] -> ./tui.tsx）
```

## 回滚 / 卸载

1. 编辑 `~/.config/opencode/cli.json`：移除 `"-opencode.sidebar.todo"` 与 `opencode-smart-todo` 插件条目，即可恢复 OpenCode 内置 Todo。
2. 若不再需要，删除克隆目录（以及你本地复制到 `~/.config/opencode/local-plugins/opencode-smart-todo` 的副本）。
3. 重启或重新打开 OpenCode TUI。

## License

MIT
