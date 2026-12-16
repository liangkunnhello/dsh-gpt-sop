# dsh-gpt-sop

把 GPTSOP 挂进 DSH 左侧栏：点一下图标，主区域就显示 GPTSOP 界面。

**只读 GPTSOP 的前端构建产物，不修改 GPTSOP 任何代码。**

## 它做了什么

两半，各管一件事：

| 半 | 文件 | 职责 |
|---|---|---|
| 服务端 | `index.js` | 把 GPTSOP 的 `dist` 目录以只读静态路由挂到 `/gpt-sop/`（同源，不额外占端口） |
| 客户端 | `client.js` | 左侧栏注册入口图标 + 主区域注册面板（iframe 指向 `/gpt-sop/`） |

两个注册必须配对，id 保持一致：

```
sidebar.panellist  id  = 'gpt-sop'   → 左侧栏那一行
main               key = 'gpt-sop'   → 主区域面板
```

这是 DSH 0.2.2-rc.5 的机制：`dsh-client-ui-layout` 的 `retainMainPanels` 取的就是
`ctx.slots.entries('main')` 里各 entry 的 `options.key`。

## 为什么用同源路由而不是直连别的端口

1. **同源** → iframe 不受跨域限制，以后要读 DOM / postMessage 不会被拦
2. **不占端口** → DSH 起在哪就在哪，不用另外维护一个静态服务
3. **不碰 GPTSOP** → 只是把它的 `dist` 当静态资源读出来

## 安装

### 方式一：从 GitHub 安装（推荐，DSH 内可检查更新）

在 DSH 的插件管理里填地址（或让 DSH 装）：

```
github:liangkunnhello/dsh-gpt-sop#<完整 commit sha>
```

在 `~/.dsh/profiles/web` 下也可以直接：

```powershell
pnpm add github:liangkunnhello/dsh-gpt-sop#<完整 commit sha>
```

装完后在 `~/.dsh/profiles/web/cordis.patch.yml` 里保留本插件行（`id: gpt-sop` / `name: dsh-gpt-sop` / `config.staticDir`）。

更新流程：

1. 本地改插件，跑 `npm run harness:check` 确认语法；
2. `git add -A && git commit -m "..." && git push`；
3. DSH 插件管理里点更新（会装到仓库最新 commit），或手动 `pnpm add github:liangkunnhello/dsh-gpt-sop#<新 sha>`；
4. 完全退出并重启 DSH。

### 方式二：本地脚本安装（不联网）

```powershell
cd C:\Users\admin\Videos\dsh-gpt-sop
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

之后日常改完插件用 `.\update.ps1`（加 `-Bump` 自动升 patch 版本）同步到 profile。

然后**完全退出并重启 DSH**（重启宿主进程，不是刷新页面）。

## 前置条件

GPTSOP 前端要有构建产物。没有的话先在 GPTSOP 项目里跑：

```bash
cd C:\Users\admin\Videos\gpt_image_playground
npm run build
```

产物目录不是 `gpt_image_playground/dist` 时，改 `cordis.patch.yml` 里的 `config.staticDir`。

## 排查

| 现象 | 检查 |
|---|---|
| 左侧栏没有「GptSop」图标 | DSH 启动日志里搜 `[dsh-gpt-sop]`；没有说明插件没加载，检查 patch 行 |
| 图标有、面板空白 | 浏览器打开 `http://127.0.0.1:3080/gpt-sop/`，看是否 200 |
| 上面那个地址 404 | `staticDir` 指错了，或 `dist` 还没构建 |
| 地址能开、面板还是空 | 页面自身脚本报错，开 devtools 看 console |

## 卸载

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
```

会删掉 `node_modules/dsh-gpt-sop` 并从 `cordis.patch.yml` 摘掉本插件块，同时备份原配置。

## 边界

- **不写文件、不起子进程、不发对外请求**
- 静态路由做了路径穿越防护（`..`、绝对路径注入一律 404）
- 只允许读取 `staticDir` 目录内部的文件
- 目录不存在时降级成一张说明页，不会让 DSH 启动失败
