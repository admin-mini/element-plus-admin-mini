<template>
  <div>
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="tip"
      title="平台模型只读（由系统租户维护）；「我的模型」可填写自己的地址与密钥，仅本租户可用。"
    />

    <el-button v-if="$p('ai:model:edit')" type="primary" icon="plus" @click="openForm()" style="margin-bottom: 12px">
      新增模型
    </el-button>

    <el-table :data="rows" v-loading="loading" border>
      <el-table-column prop="name" label="名称" min-width="160" />
      <el-table-column prop="modelName" label="模型标识" min-width="180" />
      <el-table-column label="类型" width="110">
        <template #default="{ row }">
          <el-tag size="small" :type="typeTag(row.modelType)">{{ typeText(row.modelType) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="归属" width="90">
        <template #default="{ row }">
          <el-tag size="small" :type="row.platform ? 'info' : 'success'">
            {{ row.platform ? '平台' : '我的' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="baseUrl" label="地址" min-width="220" show-overflow-tooltip />
      <el-table-column label="参数" width="170">
        <template #default="{ row }">
          <span v-if="row.modelType === 'chat'">
            {{ fmt(row.answerTokens) }} / 输出
          </span>
          <span v-else-if="row.modelType === 'embedding'">{{ row.embeddingSize }} 维</span>
          <span v-else>{{ row.rerankTopN || '-' }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="apiKeyMask" label="密钥" width="120" />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag size="small" :type="row.status === 'active' ? 'success' : 'danger'">
            {{ row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="220" fixed="right">
        <template #default="{ row }">
          <el-space spacer="|">
            <el-link
              v-if="$p('ai:model:edit') && (!row.platform || isPlatformTenant)"
              type="primary"
              @click="openForm(row)"
            >
              编辑
            </el-link>
            <el-link v-if="$p('ai:model:probe')" type="primary" @click="probe(row)">探测</el-link>
            <el-link
              v-if="$p('ai:model:delete') && (!row.platform || isPlatformTenant)"
              type="danger"
              @click="remove(row)"
            >
              删除
            </el-link>
          </el-space>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="visible" :title="form.id ? '编辑模型' : '新增模型'" width="640px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="类型" prop="modelType">
          <el-select v-model="form.modelType" style="width: 220px" @change="onTypeChange">
            <el-option label="对话 Chat" value="chat" />
            <el-option label="向量 Embedding" value="embedding" />
            <el-option label="重排 Rerank" value="rerank" />
          </el-select>
        </el-form-item>
        <el-form-item label="展示名" prop="name">
          <el-input v-model="form.name" maxlength="128" />
        </el-form-item>
        <el-form-item label="模型标识" prop="modelName">
          <el-input v-model="form.modelName" maxlength="128" placeholder="如 deepseek-v4.1-flash" />
        </el-form-item>
        <el-form-item label="协议" prop="protocol">
          <el-select v-model="form.protocol" style="width: 220px">
            <el-option label="OpenAI 兼容" value="openai" />
            <el-option label="Anthropic" value="anthropic" />
          </el-select>
        </el-form-item>
        <el-form-item label="基础地址" prop="baseUrl">
          <el-input v-model="form.baseUrl" placeholder="如 https://api.deepseek.com" />
        </el-form-item>
        <el-form-item label="密钥">
          <el-input
            v-model="form.apiKey"
            type="password"
            show-password
            :placeholder="form.id ? form.apiKeyMask || '留空表示不修改' : '租户模型必填'"
          />
        </el-form-item>
        <template v-if="form.modelType === 'chat'">
          <el-form-item label="上下文预算">
            <el-input-number v-model="form.maxAskPromptSize" :min="0" :step="1024" />
          </el-form-item>
          <el-form-item label="输出上限">
            <el-input-number v-model="form.answerTokens" :min="0" :step="256" />
          </el-form-item>
        </template>
        <el-form-item v-if="form.modelType === 'embedding'" label="向量维度">
          <el-input-number v-model="form.embeddingSize" :min="1" disabled />
          <div class="hint">全平台固定 1024，不可修改</div>
        </el-form-item>
        <el-form-item v-if="form.modelType === 'rerank'" label="重排候选数">
          <el-input-number v-model="form.rerankTopN" :min="0" />
        </el-form-item>
        <el-form-item label="能力标签">
          <el-input v-model="form.capability" placeholder="逗号分隔，如 vision,audio" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import * as modelApi from '@/api/ai/model-api'
import message from '@/utils/message'
import { useSystemStore } from '@/stores/index'

const systemStore = useSystemStore()

const loading = ref(false)
const saving = ref(false)
const rows = ref([])
const visible = ref(false)
const formRef = ref()
const form = ref(emptyForm())

/** 系统租户才能维护平台模型 */
const isPlatformTenant = computed(() => Number(systemStore.state.tenantId) === 1)

const rules = {
  modelType: [{ required: true, message: '请选择类型', trigger: 'change' }],
  name: [{ required: true, message: '请输入展示名', trigger: 'blur' }],
  modelName: [{ required: true, message: '请输入模型标识', trigger: 'blur' }],
  baseUrl: [{ required: true, message: '请输入基础地址', trigger: 'blur' }]
}

function emptyForm() {
  return {
    id: null,
    modelType: 'chat',
    name: '',
    modelName: '',
    protocol: 'openai',
    baseUrl: '',
    apiKey: '',
    maxAskPromptSize: 131072,
    answerTokens: 4000,
    embeddingSize: 1024,
    rerankTopN: null,
    capability: ''
  }
}

const typeText = (t) => ({ chat: '对话', embedding: '向量', rerank: '重排' }[t] || t)
const typeTag = (t) => ({ chat: 'primary', embedding: 'success', rerank: 'warning' }[t] || 'info')
const fmt = (n) => (n === null || n === undefined ? '-' : n.toLocaleString())

async function load() {
  loading.value = true
  try {
    const res = await modelApi.getModelPage({ current: 1, size: 200 })
    rows.value = res.data?.records || []
  } finally {
    loading.value = false
  }
}

function openForm(row) {
  form.value = row ? { ...row, apiKey: '' } : emptyForm()
  visible.value = true
}

function onTypeChange() {
  if (form.value.modelType === 'embedding') form.value.embeddingSize = 1024
}

async function submit() {
  await formRef.value?.validate()
  saving.value = true
  try {
    await modelApi.saveModel({ ...form.value })
    message.success('保存成功')
    visible.value = false
    load()
  } finally {
    saving.value = false
  }
}

async function probe(row) {
  const res = await modelApi.probeModel({
    id: row.id,
    modelType: row.modelType,
    baseUrl: row.baseUrl,
    modelName: row.modelName,
    protocol: row.protocol
  })
  const r = res.data
  if (r?.success) message.success(`${r.message}（${r.latencyMs} ms）`)
  else message.warning(r?.message || '探测失败')
}

function remove(row) {
  message
    .syncConfirm(`确定删除模型「${row.name}」？`, () => modelApi.deleteModel([row.id]))
    .then(load)
    .catch(() => {})
}

onMounted(load)
</script>

<style lang="scss" scoped>
.tip {
  margin-bottom: 14px;
  max-width: 760px;
}
.hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-left: 8px;
}
</style>
