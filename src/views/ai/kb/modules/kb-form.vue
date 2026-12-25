<template>
  <admin-dialog-content v-loading="loading">
    <el-form label-position="top">
      <el-form-item label="名称" required>
        <el-input v-model="name" maxlength="128" />
      </el-form-item>
      <el-form-item label="说明">
        <el-input v-model="description" type="textarea" :rows="3" maxlength="512" />
      </el-form-item>
      <el-form-item label="向量化模型">
        <el-select v-model="embeddingModelId" clearable placeholder="不选 = 纯字面检索" style="width: 100%">
          <el-option v-for="m in embeddingModels" :key="m.id" :label="`${m.name}（${m.modelName}）`" :value="m.id" />
        </el-select>
        <div class="hint">选了才会做向量召回；未选或向量失败时自动退化为字面检索。</div>
      </el-form-item>
      <el-form-item label="重排模型">
        <el-select v-model="rerankModelId" clearable placeholder="不选 = 不重排" style="width: 100%">
          <el-option v-for="m in rerankModels" :key="m.id" :label="`${m.name}（${m.modelName}）`" :value="m.id" />
        </el-select>
        <div class="hint">重排只调整候选顺序，不能解决"根本没召回"的问题。</div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button type="primary" :loading="loading" :disabled="!name.trim()" @click="submit">确定</el-button>
      <el-button @click="$emit('end')">取消</el-button>
    </template>
  </admin-dialog-content>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import * as kbApi from '@/api/ai/kb-api'
import * as modelApi from '@/api/ai/model-api'
import message from '@/utils/message'

const emits = defineEmits(['end', 'success'])
const name = ref('')
const description = ref('')
const loading = ref(false)
const embeddingModelId = ref(null)
const rerankModelId = ref(null)
const embeddingModels = ref([])
const rerankModels = ref([])

async function loadModels() {
  const [emb, rer] = await Promise.all([
    modelApi.getModelList('embedding').catch(() => ({ data: [] })),
    modelApi.getModelList('rerank').catch(() => ({ data: [] }))
  ])
  embeddingModels.value = emb.data || []
  rerankModels.value = rer.data || []
}

async function submit() {
  loading.value = true
  try {
    // 新建后紧接着保存模型引用：add 接口只收名称与说明
    const res = await kbApi.addKb({ name: name.value, description: description.value })
    const kbId = res.data
    if (kbId && (embeddingModelId.value || rerankModelId.value)) {
      await kbApi.editKb({
        id: kbId,
        name: name.value,
        description: description.value,
        embeddingModelId: embeddingModelId.value,
        rerankModelId: rerankModelId.value
      })
    }
    message.success('创建成功')
    emits('success')
    emits('end')
  } finally {
    loading.value = false
  }
}

onMounted(loadModels)
</script>

<style lang="scss" scoped>
.hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 4px;
}
</style>
