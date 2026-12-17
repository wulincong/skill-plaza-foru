# 纯 HTML 落地方式：不用构建工具也能用 Recharts

Recharts 是 React 组件库，所以不管走哪条路线，页面上都得有 React 的运行时。区别只在于 React、Recharts 和图表代码是**提前打包好**，还是**打开页面时现加载**。下面几种方式都在 recharts 3.11.3 上实测过：双击直接打开（`file://`），控制台无报错。

## 先选方式

| | B 打包成单文件（首选） | A 免构建模板 | C CDN + Babel |
|---|---|---|---|
| 产物 | 一个 HTML，全部内联 | 一个 HTML + `vendor/` 目录 | 一个 HTML |
| 需要什么 | Node，和一份装了 react / recharts / esbuild 的 `node_modules` | 什么都不需要 | 网络 |
| 离线可用 | 是 | 是 | 否 |
| 体积 | 600–675 KB（gzip 约 190 KB） | 893 KB | 3.78 MB |
| 图表代码怎么写 | 配方 TSX **原样** | 把 JSX 改写成 htm 语法 | JSX / TSX 原样 |
| 控制台 | 干净 | 干净 | Babel 提示“不要用于生产环境” |

- **有 Node 就用 B。** 产物是一个文件，最稳、最快，配方一行都不用改。ZCode 所在的机器一般都有 Node。
- **没有 Node，或者用户要亲手在页面里改图表代码，用 A。**
- **C 只在“想直接贴 JSX、又没有 Node”时考虑**，并把它的代价告诉用户。

## 方式 B：打包成单文件

图表文件只要默认导出一个 React 组件。可以直接用配方 ID，也可以先把配方复制出来、改好数据再用：

```bash
node <技能目录>/scripts/build-standalone-html.mjs <配方ID 或 chart.tsx> [-o 输出.html] [--title 标题] [--width 600 --height 360]

# 例：把“带参考线的折线图”打包成一个 600×360 的页面
node <技能目录>/scripts/build-standalone-html.mjs line-reference-lines -o 成交额.html --title "月度成交额" --width 600 --height 360
```

- 不写 `--width` / `--height` 时图表撑满整个窗口；写了就是页面居中的定尺寸图表。
- React、ReactDOM、Recharts 全部内联，生产版本，没有运行时转换。排查问题需要 React 的警告时加 `--dev`。

脚本需要一份包含 `react`、`react-dom`、`recharts`、`esbuild` 的 `node_modules`，查找顺序是：`--modules` 指定的目录 → 技能旁边的 `node_modules` → 当前目录的 `node_modules`。哪个 Vite + Recharts 项目的 `node_modules` 都满足。都找不到时，在任意空目录装一次，再用 `--modules` 指过去：

```bash
npm init -y && npm install react react-dom recharts esbuild
# 国内网络在命令末尾加 --registry=https://registry.npmmirror.com
```

## 方式 A：免构建模板

把 `assets/standalone/` 整个目录（`template.html` 和 `vendor/`）复制到用户项目里，改页面底部的图表代码即可。页面结构：

```html
<div id="root"></div>

<!-- vendor/ 与本文件放在一起即可离线使用 -->
<script src="./vendor/react-globals.min.js"></script>
<script src="./vendor/Recharts.js"></script>
<script src="./vendor/htm.js"></script>

<script>
  const { LineChart, Line, XAxis, YAxis, Tooltip } = Recharts;
  const { useState } = React;
  const html = htm.bind(React.createElement);

  function LineSimple() {
    return html`
      <${LineChart} responsive data=${data} style=${{ width: '100%', height: '100%' }}>
        <${XAxis} dataKey="name" />
        <${YAxis} width="auto" />
        <${Tooltip} />
        <${Line} type="monotone" dataKey="uv" stroke="#8884d8" />
      <//>
    `;
  }

  ReactDOM.createRoot(document.getElementById('root')).render(html`<${LineSimple} />`);
</script>
```

图表的尺寸由 `#root` 的 CSS 决定（配方默认撑满父容器），所以 `#root` 要有明确的高度。

### 把配方的 JSX 改写成 htm

htm 用模板字符串模仿 JSX，不需要构建。改写规则如下，其余写法（条件渲染、`map` 加 `key`、事件、`ref`、样式对象）与 JSX 相同：

| JSX | htm |
|---|---|
| `<LineChart data={data}>…</LineChart>` | `<${LineChart} data=${data}>…<//>` |
| `<XAxis dataKey="name" />` | `<${XAxis} dataKey="name" />` |
| 成员组件 `<Foo.Bar />` | `<${Foo.Bar} …>` |
| `strokeWidth={2}`、`margin={{ top: 5 }}` | `strokeWidth=${2}`、`margin=${{ top: 5 }}` |
| 布尔属性 `responsive` | 照写；显式的 `dot={false}` 写成 `dot=${false}` |
| `{...props}` | `...${props}` |
| `<>…</>` | `<${React.Fragment}>…<//>`（htm 的 `<>` 会生成空标签名，React 报错） |
| `{/* 注释 */}` | `<!-- 注释 -->`（`{/* */}` 会被当成文字输出） |
| `import { Line } from 'recharts'` | 删掉，改为 `const { Line } = Recharts;`，Hook 取自 `React` |
| TypeScript 的类型标注、泛型参数 | 删掉（这里是纯 JavaScript） |

空白规则与 JSX 一致：子元素之间的换行和缩进会被忽略，同一行文字里的空格保留。不想用 htm 也可以直接写 `React.createElement(type, props, ...children)`，只是嵌套深了不好读。

### vendor/ 里是什么

- `react-globals.min.js`：React 19 + ReactDOM + react-is 打成的一个经典脚本，暴露 `window.React`、`window.ReactDOM`、`window.ReactIs`。Recharts 的 UMD 版需要这三个全局变量，而 React 19 不再发布 UMD 版，所以这个文件由 `scripts/build-standalone-assets.mjs` 从已安装的包生成。
- `Recharts.js`：Recharts 官方 UMD 版（压缩后的生产版本），组件都在 `window.Recharts` 上；`Recharts.js.LICENSE.txt` 是它的许可声明。
- `htm.js`：htm 3.1.1 的 UMD 版，全局变量 `htm`。

有网络、不想带 `vendor/` 时，可以换成 CDN 上的 React 18（最后一个发布 UMD 版的大版本）三件套 + Recharts UMD + htm，写法完全相同，同样实测可用：

```
https://registry.npmmirror.com/react/18.3.1/files/umd/react.production.min.js
https://registry.npmmirror.com/react-dom/18.3.1/files/umd/react-dom.production.min.js
https://registry.npmmirror.com/react-is/18.3.1/files/umd/react-is.production.min.js
https://registry.npmmirror.com/recharts/3.11.3/files/umd/Recharts.js
https://registry.npmmirror.com/htm/3.1.1/files/dist/htm.umd.js
```

这些脚本必须是普通 `<script>`，不能写成 `type="module"`：Recharts 的 UMD 包装靠 `this` 找全局对象。

## 方式 C：CDN + Babel 独立版

网上教程里最常见的做法：引入 Babel 独立版，页面里直接写 JSX 或 TSX：

```html
<script src="https://registry.npmmirror.com/react/18.3.1/files/umd/react.production.min.js"></script>
<script src="https://registry.npmmirror.com/react-dom/18.3.1/files/umd/react-dom.production.min.js"></script>
<script src="https://registry.npmmirror.com/react-is/18.3.1/files/umd/react-is.production.min.js"></script>
<script src="https://registry.npmmirror.com/recharts/3.11.3/files/umd/Recharts.js"></script>
<script src="https://registry.npmmirror.com/@babel/standalone/7.28.5/files/babel.min.js"></script>

<script type="text/babel" data-presets="react">
  {/* JSX 写在这里；TSX 用 data-presets="react,typescript" */}
</script>
```

实测可用，但代价明显：Babel 独立版一个文件就有 3 MB，每次打开页面都要在浏览器里现场转换，控制台还会打出“请预编译，不要用于生产环境”的警告。页面里**所有**含 JSX 的脚本都必须标 `type="text/babel"`，漏掉一个就是语法错误。

## 维护

升级 react 或 recharts 后运行 `node scripts/build-standalone-assets.mjs` 重新生成 `vendor/`，让免构建模板与配方保持同一个版本。它需要在某个 `node_modules` 里找到 `react`、`react-dom`、`react-is`、`recharts`、`htm`、`esbuild`，查找顺序与打包脚本相同。
