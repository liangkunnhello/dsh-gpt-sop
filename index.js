/**
 * dsh-gpt-sop —— 服务端半部分（Node / Cordis 插件行）
 *
 * 职责只有一件事：把 GPTSOP 前端构建产物（dist）以**同源前缀路由**挂到 DSH 的
 * webServer 上，供客户端半部分的 iframe 加载。
 *
 * 为什么用同源前缀路由而不是让 iframe 直连别的端口：
 *   1. 同源 => 不受 iframe 跨域限制，Future 需要读 DOM / 传消息时不会被拦；
 *   2. 不占用额外端口，DSH 起在哪就在哪；
 *   3. 不修改 GPTSOP 任何代码，只是把它的 dist 目录当静态资源读出来。
 *
 * 安全边界：
 *   - 只读，且只允许读取配置里 staticDir 目录内部的文件（resolve + 前缀校验，拒绝 .. 逃逸）；
 *   - 不写任何文件、不执行子进程、不发对外网络请求；
 *   - 未配置或目录不存在时自动降级：路由仍然注册，但返回一段说明页，不会让宿主报错。
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

export const name = 'dsh-gpt-sop';

/** 依赖宿主的 webServer 服务；不注入 agent 侧任何服务。 */
export const inject = ['webServer'];

/** 路由前缀：最终面板地址是 http://<dsh-host>/gpt-sop/ */
const ROUTE_PREFIX = '/gpt-sop';

/** 常见静态资源的 MIME 表；未知类型按二进制流返回。 */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const mimeOf = (file) => MIME[extname(file).toLowerCase()] || 'application/octet-stream';

/**
 * 把 URL 路径映射成 staticDir 内的绝对文件路径。
 * 任何越界（.. / 绝对注入）一律返回 null，由调用方回 404。
 *
 * @param {string} staticDir - 允许读取的根目录（绝对路径）。
 * @param {string} urlPath - 去掉前缀后的请求路径，例如 `/assets/index-xxx.js`。
 * @returns {string | null} 命中且存在的文件绝对路径。
 */
function resolveInside(staticDir, urlPath) {
  // 去掉查询串残留与开头斜杠，再 normalize 消掉 `..`
  const rel = normalize(decodeURIComponent(urlPath).replace(/^\/+/, ''));
  if (rel.startsWith('..') || rel.includes(`..${sep}`)) return null;

  const target = resolve(join(staticDir, rel));
  // 必须落在 staticDir 之内（加 sep 防止前缀同名目录误判）
  if (target !== staticDir && !target.startsWith(staticDir + sep)) return null;
  if (!existsSync(target) || !statSync(target).isFile()) return null;
  return target;
}

/** 目录没配好时给一张自解释的说明页，而不是让 iframe 显示空白。 */
const placeholderHtml = (detail) => `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GPTSOP 未接通</title>
<style>
  html,body{height:100%;margin:0}
  body{display:flex;align-items:center;justify-content:center;background:#f7f6f4;color:#1c1917;
       font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;padding:24px}
  .card{max-width:640px;background:#fff;border:1px solid #e4e1dc;border-radius:12px;padding:24px 28px}
  h1{font-size:16px;margin:0 0 12px}
  p{font-size:13px;line-height:1.7;margin:6px 0;color:#57534e}
  code{background:#f0eeea;padding:1px 6px;border-radius:4px;font-size:12px}
  .hint{margin-top:14px;padding-top:12px;border-top:1px solid #e4e1dc;color:#78716c;font-size:12px}
</style></head>
<body><div class="card">
  <h1>GPTSOP 前端还没接上</h1>
  <p>插件路由已注册，但没找到要托管的前端构建目录。</p>
  <p>当前查找的目录：<code>${detail.staticDir}</code></p>
  <p>${detail.reason}</p>
  <div class="hint">
    解决方式（二选一）：<br>
    1. 在 GPTSOP 项目里执行 <code>npm run build</code> 生成 <code>dist</code>；<br>
    2. 修改本插件 <code>cordis.patch.yml</code> 里 <code>config.staticDir</code> 指向你实际的构建目录，然后重启 DSH。
  </div>
</div></body></html>`;

/**
 * 插件入口。Cordis 在加载时调用一次，返回的 disposer 由 ctx.effect 托管。
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx - 宿主上下文。
 * @param {{ staticDir?: string }} config - 由 cordis.patch.yml 的 config 传入。
 */
export function apply(ctx, config = {}) {
  // staticDir 优先级：profile patch 的 config.staticDir > 环境变量 > 空（显示说明页）
  // 不硬编码任何人的本机路径，别人装这个插件时由他自己的 cordis.patch.yml 指定
  const staticDir = resolve(
    config.staticDir || process.env.GPT_SOP_STATIC_DIR || '',
  );

  // 启动时只提示，不抛错：目录缺失不应拖垮 DSH 启动
  if (!existsSync(staticDir)) {
    console.warn(`[dsh-gpt-sop] 静态目录不存在，面板会显示说明页：${staticDir}`);
  }

  const resource = async (request) => {
    const url = new URL(request.url);

    // 只响应 GET / HEAD，其余方法一律 405
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    }

    // 前缀本身不带斜杠时补一个，保证页面内相对路径 ./assets/... 解析正确
    if (url.pathname === ROUTE_PREFIX) {
      return new Response(null, {
        status: 302,
        headers: { Location: `${ROUTE_PREFIX}/` },
      });
    }

    const relPath = url.pathname.slice(ROUTE_PREFIX.length) || '/';
    const isRoot = relPath === '/' || relPath === '';

    // 目录不可用时给说明页（只在页面请求上给，资源请求继续 404）
    if (!existsSync(staticDir)) {
      if (isRoot) {
        return new Response(placeholderHtml({
          staticDir,
          reason: '该目录当前不存在。',
        }), {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      }
      return new Response('Not Found', { status: 404 });
    }

    // 根路径回 index.html；其余按文件解析
    const file = resolveInside(staticDir, isRoot ? 'index.html' : relPath);

    if (!file) {
      // SPA 兜底：无扩展名的路径回 index.html，交给前端路由处理
      const hasExt = extname(relPath) !== '';
      if (!hasExt) {
        const fallback = resolveInside(staticDir, 'index.html');
        if (fallback) {
          const html = await readFile(fallback);
          return new Response(html, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
          });
        }
      }
      return new Response('Not Found', { status: 404 });
    }

    // 指纹化资源长缓存，HTML 不缓存（避免改了构建产物还被旧缓存挡住）
    const isHashedAsset = /[.-][A-Za-z0-9_-]{8,}\./.test(file);
    const cacheControl = isHashedAsset
      ? 'public, max-age=31536000, immutable'
      : 'no-store';

    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: { 'Content-Type': mimeOf(file), 'Cache-Control': cacheControl },
      });
    }

    return new Response(createReadStream(file), {
      status: 200,
      headers: { 'Content-Type': mimeOf(file), 'Cache-Control': cacheControl },
    });
  };

  ctx.effect(() =>
    ctx.webServer.register({
      kind: 'prefix',
      path: ROUTE_PREFIX,
      resource,
    }),
  );

  console.log(`[dsh-gpt-sop] 已托管 ${staticDir} → ${ROUTE_PREFIX}/`);
}
