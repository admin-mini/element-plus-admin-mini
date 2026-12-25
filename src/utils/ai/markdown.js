/**
 * 对话消息的 Markdown 渲染。
 *
 * 为什么不引 marked / markdown-it：
 * - 体积：两个库 + 插件 ≈ 200KB，只为渲染对话气泡不值当；
 * - 安全：第三方库默认允许 raw HTML，必须再配 DOMPurify，链路更长；
 *   这里的做法是**先全量转义，再放行有限语法**，天然免疫 XSS。
 *
 * 支持的语法（只覆盖模型常见输出）：
 * - ``` 代码块（带语言标注，保留缩进与换行）
 * - `行内代码`
 * - **粗体**、*斜体*
 * - # / ## / ### 标题
 * - - / * / 1. 列表
 * - [文本](链接) —— 只放行 http/https
 * - [n] 引用角标（渲染成可点击的 span）
 *
 * 不支持表格、图片、HTML 内嵌：对话场景用不到，且表格解析很容易出错。
 */

/** 语言标注 → 显示名。未登记的原样显示。 */
const LANG_LABEL = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  jsx: 'JSX',
  java: 'Java',
  csharp: 'C#',
  cs: 'C#',
  cpp: 'C++',
  'c++': 'C++',
  c: 'C',
  python: 'Python',
  py: 'Python',
  php: 'PHP',
  go: 'Go',
  golang: 'Go',
  rust: 'Rust',
  sql: 'SQL',
  bash: 'Bash',
  sh: 'Shell',
  shell: 'Shell',
  powershell: 'PowerShell',
  ps1: 'PowerShell',
  json: 'JSON',
  xml: 'XML',
  html: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  yaml: 'YAML',
  yml: 'YAML',
  text: 'Text',
  txt: 'Text'
}

/** HTML 转义：所有文本进入 DOM 前必须经过它。 */
export function escapeHtml(text) {
  if (text === null || text === undefined) return ''
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** 只放行 http/https/mailto，其余（javascript:、data:）返回 null。 */
function safeUrl(url) {
  const u = String(url || '').trim()
  if (!u) return null
  if (/^(https?:|mailto:)/i.test(u)) return u
  return null
}

/**
 * 行内渲染：粗体、斜体、行内代码、链接、引用角标。
 * 输入必须是**已转义**的文本。
 */
function renderInline(escaped) {
  let s = escaped

  // 行内代码先处理，避免其中的 * 被当成粗体
  const codes = []
  s = s.replace(/`([^`\n]+)`/g, (_, code) => {
    codes.push(code)
    return `\u0000CODE${codes.length - 1}\u0000`
  })

  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')

  // 链接：href 已转义过，再校验协议
  s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (whole, text, href) => {
    const safe = safeUrl(href.replace(/&amp;/g, '&'))
    if (!safe) return whole
    return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${text}</a>`
  })

  // 引用角标 [1]，渲染成可点击
  s = s.replace(/\[(\d+)\]/g, '<span class="ref" data-ref="$1">[$1]</span>')

  // 还原行内代码
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => `<code class="inline">${codes[Number(i)]}</code>`)
  return s
}

/**
 * 把 Markdown 文本渲染成 HTML。
 *
 * @param {string} text 原始 Markdown
 * @returns {string} 可安全 v-html 的 HTML
 */
export function renderMarkdown(text) {
  if (!text) return ''
  const raw = String(text)

  // 1) 先把代码块整体抽出来，避免块内内容被当成 Markdown 解析
  //
  // 正则要点（线上踩过的坑）：
  // - 围栏可以是 3 个或更多反引号（模型偶尔输出 4 个），用 backreference 配对；
  // - 围栏允许前置缩进（列表里嵌代码块很常见），缩进不参与语言识别；
  // - 语言与内容之间允许空格/换行混用。
  const blocks = []
  const withoutCode = raw.replace(
    /^[ \t]*(`{3,})([\w+#-]*)[ \t]*\r?\n?([\s\S]*?)\r?\n?[ \t]*\1[ \t]*$/gm,
    (_, fence, lang, code) => {
      blocks.push({ lang: (lang || '').toLowerCase(), code })
      // 占位符单独成行，前后不加缩进，避免被当成段落文本
      return `\u0000BLOCK${blocks.length - 1}\u0000`
    }
  )

  // 2) 逐行处理块级语法
  const lines = withoutCode.split('\n')
  const out = []
  let listType = null // 'ul' | 'ol' | null

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`)
      listType = null
    }
  }

  const renderBlock = (b) => {
    const label = LANG_LABEL[b.lang] || b.lang || 'CODE'
    return (
      `<div class="code-block"><div class="code-head"><span>${escapeHtml(label)}</span>` +
      `<button type="button" class="code-copy" data-copy="1">复制</button></div>` +
      `<pre><code>${escapeHtml(b.code.replace(/\n$/, ''))}</code></pre></div>`
    )
  }

  for (const line of lines) {
    // 占位符可能夹在空白里（上面把缩进吃掉了，但保险起见仍宽松匹配）
    const blockMatch = line.match(/^\s*\u0000BLOCK(\d+)\u0000\s*$/)
    if (blockMatch) {
      closeList()
      const b = blocks[Number(blockMatch[1])]
      if (b) {
        out.push(renderBlock(b))
      }
      continue
    }

    const trimmed = line.trim()
    if (!trimmed) {
      closeList()
      continue
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.*)$/)
    if (heading) {
      closeList()
      const level = heading[1].length + 2 // # → h3，避免与页面标题冲突
      out.push(`<h${level}>${renderInline(escapeHtml(heading[2]))}</h${level}>`)
      continue
    }

    const ordered = trimmed.match(/^(\d+)\.\s+(.*)$/)
    if (ordered) {
      if (listType !== 'ol') {
        closeList()
        out.push('<ol>')
        listType = 'ol'
      }
      out.push(`<li>${renderInline(escapeHtml(ordered[2]))}</li>`)
      continue
    }

    const bullet = trimmed.match(/^[-*+]\s+(.*)$/)
    if (bullet) {
      if (listType !== 'ul') {
        closeList()
        out.push('<ul>')
        listType = 'ul'
      }
      out.push(`<li>${renderInline(escapeHtml(bullet[1]))}</li>`)
      continue
    }

    closeList()
    out.push(`<p>${renderInline(escapeHtml(line))}</p>`)
  }
  closeList()

  return out.join('')
}

/** 提取代码块里的纯文本，供"复制"按钮使用。 */
export function collectCodeBlocks(text) {
  if (!text) return []
  const blocks = []
  String(text).replace(/```([\w+#-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    blocks.push({ lang: (lang || '').toLowerCase(), code: code.replace(/\n$/, '') })
    return ''
  })
  return blocks
}
