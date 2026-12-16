/* dsh-gpt-sop —— 客户端半部分（浏览器 bundle）
 *
 * 在 DSH 左侧栏注册一个「GptSop」入口，点开后在主区域显示 GPTSOP 界面。
 *
 * 两个注册必须配对，id / key 一致：
 *   - sidebar.panellist  id  = 'gpt-sop'  → 左侧栏那一行（注册的是**图标**组件）
 *   - main               key = 'gpt-sop'  → 主区域面板（keyed slot，按 activePanelId 命中）
 * 配对依据来自 DSH 0.2.2-rc.5 的 dsh-client-ui-layout：
 *   layout.retainMainPanels 取的就是 ctx.slots.entries('main') 里各 entry 的 options.key。
 *
 * 面板内容用 iframe 指向服务端半注册的同源前缀路由 /gpt-sop/，
 * 因此不跨域、不额外占端口。
 */
window.__ModuleLoader__.load({
  id: 'dsh-gpt-sop',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    var react = require('react');

    /** 面板 id：左侧栏行与主面板 key 必须完全相同 */
    var PANEL_ID = 'gpt-sop';

    /** iframe 地址：由服务端半的 prefix 路由提供（同源） */
    var IFRAME_SRC = '/gpt-sop/';

    /** 只依赖 slots 服务；不碰 agent 侧任何东西 */
    var inject = ['slots'];

    /* ---------- 左侧栏图标 ---------- */

    // 简单的「图片 + 山」轮廓，18px 下也清楚；用 currentColor 跟随主题
    function GptSopIcon(props) {
      var size = props.size || 16;
      var active = props.active;
      return react.createElement(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: active ? 2 : 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { display: 'block' },
        },
        // 外框（一张画布）
        react.createElement('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2.5 }),
        // 内部：太阳 + 山，表示「出图」
        react.createElement('circle', { cx: 8.5, cy: 9.5, r: 1.4 }),
        react.createElement('path', { d: 'M4 17l4.5-4.5 3.2 3.2 2.6-2.2L20 17' }),
      );
    }

    /* ---------- 主区域面板 ---------- */

    // 面板外壳：撑满可用高度，内部 iframe 100%
    var WRAP_STYLE = {
      display: 'flex',
      flexDirection: 'column',
      flex: 1,
      minHeight: 0,
      height: '100%',
      width: '100%',
      background: 'transparent',
    };

    var IFRAME_STYLE = {
      display: 'block',
      flex: 1,
      minHeight: 0,
      width: '100%',
      height: '100%',
      border: '0',
      background: '#fff',
    };

    function GptSopPanel() {
      return react.createElement(
        'div',
        { style: WRAP_STYLE, 'data-panel': PANEL_ID },
        react.createElement('iframe', {
          src: IFRAME_SRC,
          style: IFRAME_STYLE,
          title: 'GPTSOP',
          // 同源页面，给足权限才能跑起它自己的脚本与存储
          allow: 'clipboard-read; clipboard-write; fullscreen',
          referrerPolicy: 'no-referrer',
        }),
      );
    }

    /* ---------- 注册 ---------- */

    function apply(ctx) {
      // 主区域面板：keyed slot，key 就是面板身份
      ctx.slots.inject('main', () =>
        ctx.slots.register(
          {
            name: 'main',
            key: PANEL_ID,
          },
          GptSopPanel,
        ),
      );

      // 左侧栏入口：list slot，id 需与上面的 key 一致，label 是行的显示名
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 40,
            label: 'GptSop',
          },
          GptSopIcon,
        ),
      );
    }

    exports.name = 'dsh-gpt-sop';
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
});
