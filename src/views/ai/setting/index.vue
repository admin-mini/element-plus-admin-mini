<template>
  <div class="admin-view setting-page">
    <el-tabs v-model="tab">
      <!-- 模型管理：平台模型只读 + 我的模型可增删改 -->
      <el-tab-pane label="模型管理" name="model">
        <model-manage v-if="tab === 'model'" />
      </el-tab-pane>

      <!-- 浮窗 -->
      <el-tab-pane label="全局浮窗" name="floating">
        <el-form label-width="120px" class="form">
          <el-form-item label="启用浮窗">
            <el-switch v-model="floating.enabled" />
            <span class="hint">开启后所有页面右下角会出现 AI 助手按钮</span>
          </el-form-item>
          <el-form-item label="默认助手">
            <el-select v-model="floating.assistantCode" clearable placeholder="留空用第一个已发布助手"
                       style="width: 260px">
              <el-option v-for="a in assistants" :key="a.code" :label="a.name" :value="a.code" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button v-if="$p('ai:tenantcfg:edit')" type="primary" @click="saveFloating">保存</el-button>
          </el-form-item>
        </el-form>
      </el-tab-pane>

      <!-- 用量 -->
      <el-tab-pane label="我的用量" name="quota">
        <div class="quota-cards">
          <div class="card">
            <div class="label">今日提问次数</div>
            <div class="value">{{ usage.requestsUsed }} <span class="of">/ {{ usage.requestsLimit }}</span></div>
            <el-progress :percentage="pct(usage.requestsUsed, usage.requestsLimit)" :show-text="false" />
          </div>
          <div class="card">
            <div class="label">本月 Token 用量</div>
            <div class="value">{{ usage.monthlyTokensUsed }} <span class="of">/ {{ usage.monthlyTokensLimit }}</span></div>
            <el-progress :percentage="pct(usage.monthlyTokensUsed, usage.monthlyTokensLimit)"
                         :show-text="false" />
          </div>
        </div>
        <div class="hint">每日 00:00 重置；如需提高额度请联系管理员。</div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import * as settingApi from '@/api/ai/setting-api'
import * as assistantApi from '@/api/ai/assistant-api'
import message from '@/utils/message'
import ModelManage from './modules/model-manage.vue'

const tab = ref('model')
const loading = ref(false)
const config = ref(null)
const assistants = ref([])
const usage = ref({ requestsUsed: 0, requestsLimit: 0, monthlyTokensUsed: 0, monthlyTokensLimit: 0 })

const floating = ref({ enabled: true, assistantCode: '' })
onMounted(async () => {
  loading.value = true
  try {
    const [cfg, list, u] = await Promise.all([
      settingApi.getTenantConfig().catch(() => ({ data: null })),
      assistantApi.getAssistantPage({ current: 1, size: 50, status: 'published' }).catch(() => ({ data: {} })),
      settingApi.getQuotaUsage().catch(() => ({ data: {} }))
    ])
    config.value = cfg.data
    if (cfg.data?.settings) {
      floating.value.enabled = cfg.data.settings.chatFloatingEnabled !== false
      try {
        const fc = cfg.data.settings.chatFloatingConfig
        if (fc) floating.value.assistantCode = JSON.parse(fc).assistantCode || ''
      } catch (e) {
        /* ignore */
      }
    }
    assistants.value = list.data?.records || []
    usage.value = u.data || usage.value
  } finally {
    loading.value = false
  }
})

function pct(a, b) {
  if (!b) return 0
  return Math.min(100, Math.round((a / b) * 100))
}

async function saveFloating() {
  await settingApi.saveFloating({
    chatFloatingEnabled: floating.value.enabled,
    chatFloatingConfig: JSON.stringify({ assistantCode: floating.value.assistantCode })
  })
  message.success('已保存')
}
</script>

<style lang="scss" scoped>
.form {
  max-width: 640px;
  margin-top: 16px;
}
.hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-left: 8px;
}
.tip {
  max-width: 640px;
}
.quota-cards {
  display: flex;
  gap: 20px;
  margin-bottom: 12px;

  .card {
    flex: 1;
    max-width: 300px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
    padding: 16px;

    .label {
      font-size: 13px;
      color: var(--el-text-color-secondary);
    }
    .value {
      font-size: 26px;
      font-weight: 700;
      margin: 8px 0 12px;
      .of {
        font-size: 14px;
        font-weight: normal;
        color: var(--el-text-color-secondary);
      }
    }
  }
}
</style>
