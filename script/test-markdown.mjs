/**
 * Markdown 渲染器回归测试（无依赖，node 直接跑）。
 *
 * 用法：node script/test-markdown.mjs
 *
 * 为什么用脚本而不是 vitest：项目没有测试框架，
 * 为一个纯函数引入整套测试工具不划算。
 */
import { renderMarkdown } from '../src/utils/ai/markdown.js'

let pass = 0
let fail = 0
const check = (name, cond, detail) => {
  if (cond) {
    pass++
    console.log('  ✓ ' + name)
  } else {
    fail++
    console.log('  ✗ ' + name + (detail ? ' :: ' + detail : ''))
  }
}

console.log('== 代码块（含线上踩过的坑）==')
const codeCases = [
  ['标准 json', '```json\n{"a":1}\n```'],
  ['4 个反引号', '````json\n{"a":1}\n````'],
  ['缩进的代码块', '  ```json\n  {"a":1}\n  ```'],
  ['列表内嵌代码块', '- 示例：\n  ```json\n  {"a":1}\n  ```'],
  ['语言后跟空格', '``` json\n{"a":1}\n```'],
  ['CRLF 换行', '```json\r\n{"a":1}\r\n```'],
  ['围栏无换行', '```json{"a":1}```'],
  ['无语言标记', '```\n{"a":1}\n```']
]
for (const [name, md] of codeCases) {
  const html = renderMarkdown(md)
  check(name, html.includes('code-block') && !html.includes('\u0000'), JSON.stringify(html).slice(0, 120))
}

console.log('\n== XSS 防护 ==')
check('script 被转义', !renderMarkdown('<script>alert(1)</script>').includes('<script'))
check('img onerror 被转义', !renderMarkdown('<img src=x onerror=alert(1)>').includes('<img'))
check('javascript: 不生成 a', !renderMarkdown('[x](javascript:alert(1))').includes('<a '))
check('data: 不生成 a', !renderMarkdown('[x](data:text/html,a)').includes('<a '))
check('https 生成 a', renderMarkdown('[d](https://e.com)').includes('<a '))
check('代码块内 HTML 被转义', renderMarkdown('```html\n<script>x</script>\n```').includes('&lt;script&gt;'))

console.log('\n== 基础语法 ==')
check('粗体', renderMarkdown('**粗**').includes('<strong>粗</strong>'))
check('行内代码', renderMarkdown('`a`').includes('class="inline"'))
check('角标', renderMarkdown('[1]').includes('data-ref="1"'))
check('标题降级 h3', renderMarkdown('# 标题').includes('<h3>'))
check('无序列表', renderMarkdown('- a').includes('<ul>'))
check('有序列表', renderMarkdown('1. a').includes('<ol>'))

console.log(`\n结果: ${pass} 通过, ${fail} 失败`)
process.exit(fail ? 1 : 0)
