<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="640px"
    direction="rtl"
    destroy-on-close
  >
    <div v-loading="loading" class="cite-detail">
      <template v-if="detail">
        <!-- 来源条：明确这是知识库文档原文，不是模型生成的内容 -->
        <div class="source-bar">
          <div class="source-main">
            <el-tag size="small" type="primary" effect="dark">文档原文</el-tag>
            <span class="source-title">{{ detail.title || '未命名文档' }}</span>
            <span v-if="detail.seq > 0" class="source-seq">
              第 {{ detail.seq }} 段<template v-if="detail.chunkTotal"> / 共 {{ detail.chunkTotal }}</template>
            </span>
            <span v-if="similarity !== null" class="source-score">相似度 {{ similarity }}</span>
          </div>
          <el-button size="small" text type="primary" @click="copyChunk">复制原文</el-button>
        </div>
        <div v-if="detail.headingPath" class="source-path">{{ detail.headingPath }}</div>

        <el-tabs v-model="tab" class="detail-tabs">
          <el-tab-pane label="命中片段" name="chunk">
            <div class="chunk-box">
              <div class="md" v-html="renderedChunk" />
            </div>
            <div class="note">
              以上是知识库中命中该问题的原始段落，未经模型改写。
            </div>
          </el-tab-pane>

          <el-tab-pane label="文档全文" name="doc">
            <div v-if="!detail.documentText" class="empty-hint">
              该文档没有可展示的内容（原文未保存且没有切片）。
            </div>
            <template v-else>
              <el-alert
                v-if="detail.documentTextSource === 'chunks'"
                type="info"
                :closable="false"
                show-icon
                class="tip"
                title="该文档未保存原文，以下内容由切片按顺序拼接，段与段之间可能有重叠。"
              />
              <div class="md doc-text" v-html="renderedDoc" />
            </template>
          </el-tab-pane>
        </el-tabs>
      </template>
      <el-empty v-else-if="!loading" description="引用内容不存在或已被删除" />
    </div>
  </el-drawer>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import * as chatApi from '@/api/ai/chat-api'
import { renderMarkdown } from '@/utils/ai/markdown'
import message from '@/utils/message'

const visible = defineModel({ type: Boolean, default: false })
const props = defineProps({
  /** 引用对象：{ n, chunkId, title, headingPath, seq } */
  citation: { type: Object, default: null }
})

const loading = ref(false)
const detail = ref(null)
const tab = ref('chunk')

const title = computed(() => {
  const t = detail.value?.title || props.citation?.title || '引用详情'
  const seq = detail.value?.seq ?? props.citation?.seq
  return seq > 0 ? `${t} · 段 ${seq}` : t
})

const renderedChunk = computed(() => renderMarkdown(detail.value?.content || ''))
const renderedDoc = computed(() => renderMarkdown(detail.value?.documentText || ''))

/** 相似度：取引用对象上的 score，保留两位小数 */
const similarity = computed(() => {
  const s = props.citation?.score ?? detail.value?.score
  return typeof s === 'number' && s > 0 ? s.toFixed(2) : null
})

/** 复制命中片段原文：用户常用来贴到工单/聊天里 */
async function copyChunk() {
  const text = detail.value?.content || ''
  if (!text) return
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    message.success('已复制原文')
  } catch (e) {
    message.warning('复制失败，请手动选择')
  }
}

async function load(chunkId) {
  if (!chunkId) {
    detail.value = null
    return
  }
  loading.value = true
  try {
    const res = await chatApi.getCitationDetail(chunkId)
    detail.value = res.data || null
    tab.value = 'chunk'
  } catch (e) {
    detail.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => props.citation,
  (c) => {
    if (visible.value && c?.chunkId) load(c.chunkId)
  }
)

watch(visible, (open) => {
  if (open && props.citation?.chunkId) load(props.citation.chunkId)
})
</script>

<style lang="scss" scoped>
.cite-detail {
  min-height: 200px;
}

.source-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  margin-bottom: 6px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  border-left: 3px solid var(--el-color-primary);
}

.source-main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.source-title {
  font-weight: 600;
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-seq,
.source-score {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.source-path {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin: 0 0 10px 12px;
}

.note {
  margin-top: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.tip {
  margin-bottom: 10px;
}

.chunk-box {
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-left: 3px solid var(--el-color-primary);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}

.doc-text {
  max-height: calc(100vh - 240px);
  overflow-y: auto;
  padding-right: 6px;
}

.empty-hint {
  padding: 16px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

/* Markdown 渲染样式：抽屉内同样需要代码块支持 */
.md {
  font-size: 14px;
  line-height: 1.7;
  word-break: break-word;

  :deep(p) {
    margin: 0 0 8px;
  }

  :deep(h3),
  :deep(h4) {
    margin: 16px 0 8px;
    font-size: 15px;
  }

  :deep(ul),
  :deep(ol) {
    margin: 6px 0 10px;
    padding-left: 20px;
  }

  :deep(li) {
    margin: 3px 0;
  }

  :deep(code.inline) {
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--el-fill-color);
    font-family: var(--el-font-family-mono, monospace);
    font-size: 0.92em;
  }

  :deep(.code-block) {
    margin: 10px 0;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    overflow: hidden;
  }

  :deep(.code-head) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px;
    background: var(--el-fill-color-light);
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  :deep(.code-copy) {
    padding: 2px 8px;
    border: 1px solid var(--el-border-color);
    border-radius: 4px;
    background: transparent;
    color: var(--el-text-color-regular);
    font-size: 12px;
    cursor: pointer;

    &:hover {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary);
    }
  }

  :deep(pre) {
    margin: 0;
    padding: 12px;
    overflow-x: auto;
    background: var(--el-fill-color-blank);

    code {
      font-family: var(--el-font-family-mono, monospace);
      font-size: 13px;
      line-height: 1.6;
      white-space: pre;
    }
  }

  :deep(.ref) {
    color: var(--el-color-primary);
    cursor: pointer;
    font-weight: 500;
  }
}
</style>
