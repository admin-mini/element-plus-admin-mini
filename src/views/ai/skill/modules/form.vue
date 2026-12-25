<template>
  <admin-dialog-content v-loading="loading">
    <el-alert type="info" :closable="false" show-icon class="mb">
      <template #title>
        技能的可执行体在代码里，这里只能调整<b>可配置项</b>。
        编码、执行类型、来源由代码决定，不可修改。
      </template>
    </el-alert>

    <el-form label-position="top">
      <el-form-item label="技能编码">
        <el-input :model-value="postData.name" disabled />
      </el-form-item>

      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="展示名">
            <el-input v-model="postData.displayName" maxlength="64" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="超时（毫秒，500~15000）">
            <el-input-number v-model="postData.timeoutMs" :min="500" :max="15000" :step="500" style="width: 100%" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="给模型看的描述">
        <el-input
          v-model="postData.description"
          type="textarea"
          :rows="8"
          placeholder="【用途】…&#10;【何时用】…&#10;【何时不用】…&#10;【副作用】…"
        />
        <div class="hint">
          <el-tag :type="descriptionComplete ? 'success' : 'warning'" size="small">
            {{ descriptionComplete ? '四节齐全' : '缺少四节之一，模型容易选错' }}
          </el-tag>
        </div>
      </el-form-item>

      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="风险等级">
            <el-select v-model="postData.riskLevel" style="width: 100%">
              <el-option
                v-for="opt in riskOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
                :disabled="opt.disabled"
              />
            </el-select>
            <div class="hint">
              <span class="warn">只能调高，不能调低</span>（代码声明的 {{ beanRisk }} 是下限）
            </div>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="状态">
            <el-switch v-model="postData.enabled" active-text="启用" inactive-text="停用" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item v-if="isL2OrAbove" label="执行前需要用户确认">
        <el-switch v-model="postData.requiresConfirm" />
        <div class="hint">L2 及以上强制需要确认，此处不可关闭</div>
      </el-form-item>

      <el-form-item label="参数定义（只读，来自代码）">
        <el-input
          :model-value="prettySchema"
          type="textarea"
          :rows="6"
          readonly
          placeholder="该技能无参数"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button type="primary" :loading="loading" @click="submit">保存</el-button>
      <el-button @click="$emit('end')">取消</el-button>
    </template>
  </admin-dialog-content>
</template>

<script setup>
import { ref, computed } from 'vue'
import * as skillApi from '@/api/ai/skill-api'
import message from '@/utils/message'

const props = defineProps(['row'])
const emits = defineEmits(['end', 'success'])

const loading = ref(false)

const RISK_ORDER = ['L0', 'L1', 'L2', 'L3']
const RISK_LABELS = {
  L0: 'L0 只读',
  L1: 'L1 界面交互',
  L2: 'L2 业务写入',
  L3: 'L3 系统级'
}

const postData = ref({
  name: props.row.name,
  displayName: props.row.displayName,
  description: props.row.description,
  timeoutMs: props.row.timeoutMs || 5000,
  riskLevel: props.row.riskLevel || 'L0',
  enabled: !!props.row.enabled,
  requiresConfirm: !!props.row.requiresConfirm
})

/** 代码声明的风险等级：从详情里取不到时就以当前值为下限 */
const beanRisk = ref(props.row.riskLevel || 'L0')

const riskOptions = computed(() => {
  const floor = RISK_ORDER.indexOf(beanRisk.value)
  return RISK_ORDER.map((v, i) => ({
    value: v,
    label: RISK_LABELS[v],
    // 低于代码声明的选项禁用：管理员只能调高
    disabled: i < floor
  }))
})

const isL2OrAbove = computed(() => RISK_ORDER.indexOf(postData.value.riskLevel) >= 2)

const descriptionComplete = computed(() => {
  const d = postData.value.description || ''
  return ['【用途】', '【何时用】', '【何时不用】', '【副作用】'].every((k) => d.includes(k))
})

const prettySchema = computed(() => {
  const raw = props.row.parametersSchema
  if (!raw) {
    return ''
  }
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch (e) {
    return raw
  }
})

function submit() {
  loading.value = true
  const payload = {
    name: postData.value.name,
    displayName: postData.value.displayName,
    description: postData.value.description,
    timeoutMs: postData.value.timeoutMs,
    riskLevel: postData.value.riskLevel,
    enabled: postData.value.enabled
  }
  if (isL2OrAbove.value) {
    payload.requiresConfirm = postData.value.requiresConfirm
  }
  skillApi
    .saveSkill(payload)
    .then(() => {
      message.success('已保存')
      emits('success')
      emits('end')
    })
    .catch(() => {})
    .finally(() => {
      loading.value = false
    })
}
</script>

<style scoped>
.mb {
  margin-bottom: 16px;
}
.hint {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.warn {
  color: var(--el-color-warning);
}
</style>
