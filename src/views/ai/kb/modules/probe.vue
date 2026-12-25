<template>
  <admin-dialog-content v-loading="loading">
    <div v-if="result">
      <div class="summary">
        <span class="big">{{ result.hit }}</span>
        <span class="of">/ {{ result.total }}</span>
        <span class="label">个问题能检索到本文档内容</span>
      </div>
      <div class="summary-meta">
        <span>切片 {{ result.chunkCount }} 个</span>
        <span>耗时 {{ result.elapsedMs }}ms</span>
        <span>判定阈值覆盖率 {{ percent(result.minCoverage) }}</span>
        <span v-if="result.source" :class="{ warn: result.source === 'rules' }">
          出题方式 {{ sourceText(result.source) }}
        </span>
        <span v-if="result.dropped > 0" class="warn">
          已剔除 {{ result.dropped }} 道照抄原文的题
        </span>
        <span v-if="result.suspect > 0" class="warn">
          {{ result.suspect }} 道出处存疑（不计入命中率）
        </span>
      </div>

      <el-alert
        v-if="result.note"
        type="warning"
        :closable="false"
        show-icon
        :title="result.note"
        class="tip"
      />

      <el-alert
        v-if="result.hit === result.total && result.total > 0"
        type="success"
        :closable="false"
        show-icon
        title="每道改写过的问题都能找回答案所在段落"
        class="tip"
      />
      <el-alert
        v-else-if="result.hit === 0"
        type="error"
        :closable="false"
        show-icon
        title="所有问题都检索不到本文档内容，文档可能没解析好或内容太少"
        class="tip"
      />
      <el-alert
        v-else
        type="warning"
        :closable="false"
        show-icon
        :title="`有 ${result.total - result.hit} 个问题检索不到本文档内容`"
        class="tip"
      />

      <div class="detail-title">逐题明细</div>
      <div class="detail-list">
        <div
          v-for="d in result.details"
          :key="d.seq"
          class="detail-item"
          :class="{ ok: d.matched, miss: !d.matched && !d.suspect, suspect: d.suspect }"
        >
          <div class="line-1">
            <el-tag :type="d.matched ? 'success' : (d.suspect ? 'warning' : 'danger')"
                    size="small" effect="plain">
              {{ d.matched ? '命中' : (d.suspect ? '存疑' : '未命中') }}
            </el-tag>
            <span class="q">{{ d.seq }}. {{ d.question }}</span>
            <span class="time">{{ d.elapsedMs }}ms</span>
          </div>

          <div class="metrics">
            <div class="metric">
              <span class="metric-label">覆盖率</span>
              <el-progress
                :percentage="Math.min(100, Math.round((d.coverage || 0) * 100))"
                :color="coverageColor(d)"
                :stroke-width="8"
                :show-text="false"
                class="metric-bar"
              />
              <span class="metric-val">{{ percent(d.coverage) }}</span>
            </div>
            <div v-if="d.matched" class="metric">
              <span class="metric-label">相关分</span>
              <span class="metric-val strong">{{ (d.score || 0).toFixed(3) }}</span>
            </div>
          </div>

          <div v-if="d.keywords && d.keywords.length" class="keywords">
            <span class="kw-label">检索词</span>
            <el-tag
              v-for="(k, i) in d.keywords.slice(0, 12)"
              :key="i"
              size="small"
              type="info"
              effect="plain"
              class="kw"
            >
              {{ k }}
            </el-tag>
          </div>

          <div v-if="d.matched" class="line-2">
            <div v-if="d.hitHeading" class="heading">
              <el-icon><Location /></el-icon>
              {{ d.hitHeading }}
            </div>
            <div class="snippet">{{ d.hitSnippet }}</div>
          </div>

          <div v-else class="line-2 miss-hint">
            <div class="miss-reason">{{ missReason(d) }}</div>
            <div v-if="d.expectedHeading" class="expected">
              答案应在：{{ d.expectedHeading }}
            </div>
            <div v-if="d.topHits && d.topHits.length" class="candidates">
              <div class="cand-title">该问题检索到的候选（前 {{ d.topHits.length }} 条）</div>
              <div v-for="(c, i) in d.topHits" :key="i" class="cand">
                <div class="cand-head">
                  <el-tag size="small" type="warning" effect="plain">
                    {{ c.fromThisDoc ? '本文档' : (c.docTitle || '其它文档') }}
                  </el-tag>
                  <span class="cand-score">相关分 {{ (c.score || 0).toFixed(3) }}</span>
                  <span class="cand-cov">覆盖率 {{ percent(c.coverage) }}</span>
                </div>
                <div v-if="c.headingPath" class="cand-heading">{{ c.headingPath }}</div>
                <div class="cand-snippet">{{ c.snippet }}</div>
              </div>
            </div>
            <div v-else class="no-cand">该问题在知识库里完全没有召回任何切片。</div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <el-button type="primary" :loading="loading" @click="run">重新测试</el-button>
      <el-button @click="$emit('end')">关闭</el-button>
    </template>
  </admin-dialog-content>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import * as kbApi from '@/api/ai/kb-api'

const props = defineProps(['docId'])
defineEmits(['end'])
const loading = ref(false)
const result = ref(null)

async function run() {
  loading.value = true
  try {
    const res = await kbApi.probeDoc(props.docId)
    result.value = res.data
  } finally {
    loading.value = false
  }
}

const percent = (v) => `${Math.round((v || 0) * 100)}%`

const sourceText = (s) => ({ llm: '模型改写', rules: '规则生成', none: '未生成' }[s] || s)

/** 覆盖率低于判定阈值时标红，说明"检索到了但内容对不上" */
function coverageColor(d) {
  const threshold = result.value?.minCoverage ?? 0.1
  return (d.coverage || 0) >= threshold ? '#67c23a' : '#f56c6c'
}

/**
 * 未命中原因。要能指出该改哪里：
 * 召回正确段落失败 / 召回了本文档但覆盖不足 / 召回的其实是别的文档。
 */
function missReason(d) {
  if (d.suspect) {
    return '这道题标注的出处没有召回，但本文档的其它段落命中了——可能是模型标错了出处，不计入命中率。'
  }
  if (!d.topHits || !d.topHits.length) {
    return '文档里没有相关内容，也没有其它文档命中——可以考虑补充这方面的说明。'
  }
  const onlyOthers = d.topHits.every((c) => !c.fromThisDoc)
  if (onlyOthers) {
    return '命中的都是知识库里的其它文档，本文档没有参与检索——考虑补充本文档的相关表述，或把内容合并到命中的文档。'
  }
  if (d.recalledOwnDoc) {
    return '召回了本文档，但没有找回答案所在的那一段——说明该段的表述和提问用词差得太远，建议在段落里补上用户可能用到的说法。'
  }
  return '虽然召回了一部分内容，但相关性偏低——检查标题是否清晰、关键术语是否与提问一致。'
}

onMounted(run)
</script>

<style lang="scss" scoped>
.summary {
  margin-bottom: 4px;

  .big {
    font-size: 32px;
    font-weight: 700;
    color: var(--el-color-primary);
  }
  .of {
    font-size: 18px;
    color: var(--el-text-color-secondary);
  }
  .label {
    margin-left: 8px;
    color: var(--el-text-color-regular);
  }
}

.summary-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 12px;

  .warn {
    color: var(--el-color-warning);
  }
}

.tip {
  margin-bottom: 14px;
}

.detail-title {
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 8px;
  color: var(--el-text-color-regular);
}

.detail-list {
  max-height: 420px;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.detail-item {
  padding: 10px 12px;
  border-bottom: 1px solid var(--el-border-color-extra-light);

  &:last-child {
    border-bottom: 0;
  }

  &.miss {
    background: var(--el-color-danger-light-9);
  }

  &.suspect {
    background: var(--el-color-warning-light-9);
  }

  .line-1 {
    display: flex;
    align-items: center;
    gap: 8px;

    .q {
      flex: 1;
      font-size: 13px;
      color: var(--el-text-color-primary);
    }

    .time {
      font-size: 11px;
      color: var(--el-text-color-placeholder);
      font-variant-numeric: tabular-nums;
    }
  }

  .metrics {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-top: 6px;
  }

  .metric {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;

    .metric-label {
      font-size: 11px;
      color: var(--el-text-color-secondary);
      flex-shrink: 0;
    }

    .metric-bar {
      width: 90px;
    }

    .metric-val {
      font-size: 11px;
      color: var(--el-text-color-regular);
      font-variant-numeric: tabular-nums;
      min-width: 34px;

      &.strong {
        color: var(--el-color-primary);
        font-weight: 600;
      }
    }
  }

  .keywords {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    margin-top: 6px;

    .kw-label {
      font-size: 11px;
      color: var(--el-text-color-secondary);
      margin-right: 2px;
    }

    .kw {
      max-width: 160px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .line-2 {
    margin-top: 8px;

    .heading {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      color: var(--el-color-primary);
      margin-bottom: 4px;
    }

    .snippet {
      font-size: 12px;
      color: var(--el-text-color-secondary);
      line-height: 1.6;
      background: var(--el-fill-color-light);
      padding: 6px 8px;
      border-radius: 4px;
    }

    &.miss-hint {
      .miss-reason {
        font-size: 12px;
        color: var(--el-color-danger);
        line-height: 1.6;
      }

      .expected {
        margin-top: 4px;
        font-size: 12px;
        color: var(--el-color-primary);
        line-height: 1.6;
      }

      .no-cand {
        margin-top: 6px;
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }
    }
  }

  .candidates {
    margin-top: 8px;

    .cand-title {
      font-size: 11px;
      color: var(--el-text-color-secondary);
      margin-bottom: 4px;
    }

    .cand {
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 4px;
      padding: 6px 8px;
      margin-bottom: 6px;
      background: var(--el-bg-color);

      &:last-child {
        margin-bottom: 0;
      }
    }

    .cand-head {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
      color: var(--el-text-color-secondary);

      .cand-score,
      .cand-cov {
        font-variant-numeric: tabular-nums;
      }
    }

    .cand-heading {
      font-size: 11px;
      color: var(--el-color-primary);
      margin-top: 3px;
    }

    .cand-snippet {
      font-size: 12px;
      color: var(--el-text-color-regular);
      line-height: 1.55;
      margin-top: 3px;
    }
  }
}
</style>
