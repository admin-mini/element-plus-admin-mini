<template>
  <admin-dialog-content v-loading="loading">
    <div v-if="result">
      <el-result
        v-if="result.ok"
        icon="success"
        title="体检通过"
        sub-title="可以发布了"
      />
      <el-result v-else icon="warning" title="发现问题" sub-title="请按下面提示修改后重新体检" />

      <div v-if="result.lint?.length" class="lint-list">
        <el-alert
          v-for="(it, i) in result.lint"
          :key="i"
          :type="it.level === 'error' ? 'error' : 'warning'"
          :closable="false"
          show-icon
          class="lint-item"
        >
          <template #title>{{ it.message }}</template>
          <div v-if="it.hint" class="hint">{{ it.hint }}</div>
        </el-alert>
      </div>

      <div v-if="result.budget?.length" class="budget">
        <div class="budget-title">分段预算</div>
        <div v-for="b in result.budget" :key="b.segment" class="budget-row">
          <span class="seg">
            {{ segName(b.segment) }}
            <el-tag v-if="isPlatformSegment(b.segment)" size="small" type="info">
              平台维护
            </el-tag>
          </span>
          <el-progress
            :percentage="Math.min(100, Math.round((b.tokens / (b.limit || 1)) * 100))"
            :status="progressStatus(b)"
            :stroke-width="10"
            style="flex: 1"
          />
          <span class="num" :class="{ warn: b.status === 'over' && !isPlatformSegment(b.segment) }">
            {{ b.tokens }} / {{ b.limit }}
          </span>
        </div>
        <div v-if="hasPlatformOver" class="protocol-tip">
          协议层与末尾确认由平台维护，用户无需调整；它们不阻断发布。
        </div>
      </div>

      <el-collapse v-if="result.promptPreview">
        <el-collapse-item title="查看编译后的提示词">
          <pre class="preview">{{ result.promptPreview }}</pre>
        </el-collapse-item>
      </el-collapse>
    </div>

    <template #footer>
      <el-button type="primary" :loading="loading" @click="recheck">重新体检</el-button>
      <el-button @click="$emit('end')">关闭</el-button>
    </template>
  </admin-dialog-content>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import * as assistantApi from '@/api/ai/assistant-api'

const props = defineProps(['assistantId'])
defineEmits(['end'])

const loading = ref(false)
const result = ref(null)

const segNameMap = {
  protocol: '协议层',
  protocol_tail: '末尾确认',
  role: '角色职责',
  output: '输出格式',
  textbook: '教材',
  guardrails: '红线'
}
const segName = (s) => segNameMap[s] || s

/** 平台自有段：用户改不了，超限不阻断发布，样式也不该吓人 */
const PLATFORM_SEGMENTS = ['protocol', 'protocol_tail']
const isPlatformSegment = (s) => PLATFORM_SEGMENTS.includes(s)

/** 平台段超限不算用户错误：用普通样式，不显示红色叉 */
const progressStatus = (b) => {
  if (b.status !== 'over') return ''
  return isPlatformSegment(b.segment) ? 'warning' : 'exception'
}

const hasPlatformOver = computed(
  () => (result.value?.budget || []).some(
    (b) => isPlatformSegment(b.segment) && b.status === 'over'
  )
)

async function recheck() {
  loading.value = true
  try {
    const res = await assistantApi.compileAssistant(props.assistantId)
    result.value = res.data
  } finally {
    loading.value = false
  }
}

onMounted(recheck)
</script>

<style lang="scss" scoped>
.lint-list {
  margin-bottom: 16px;
  .lint-item {
    margin-bottom: 8px;
  }
  .hint {
    font-size: 12px;
    margin-top: 4px;
  }
}
.budget {
  margin-bottom: 16px;
  .budget-title {
    font-weight: 600;
    margin-bottom: 8px;
  }
  .budget-row {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 6px;
    .seg {
      width: 80px;
      font-size: 13px;
    }
    .num {
      width: 110px;
      text-align: right;
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }
}
.num.warn {
  color: var(--el-color-danger);
  font-weight: 600;
}
.protocol-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 6px;
}
.preview {
  background: var(--el-fill-color-light);
  padding: 12px;
  border-radius: 6px;
  max-height: 300px;
  overflow: auto;
  font-size: 12px;
  white-space: pre-wrap;
}
</style>
