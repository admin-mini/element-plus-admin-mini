<template>
  <admin-dialog-content v-loading="loading">
    <el-form label-position="top">
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="名称（租户内唯一）" required>
            <el-input v-model="postData.name" maxlength="128" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="展示标题">
            <el-input v-model="postData.title" maxlength="255" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="教材正文" required>
        <el-input
          v-model="postData.content"
          type="textarea"
          :rows="14"
          placeholder="规则语法、字段白名单、输出格式等必须一字不差的内容"
        />
      </el-form-item>
      <div class="meta">
        <el-tag :type="tokenCount > 3000 ? 'danger' : 'success'" size="small">
          约 {{ tokenCount }} / 3000 tokens
        </el-tag>
        <el-radio-group v-model="postData.status" size="small">
          <el-radio-button value="draft">草稿</el-radio-button>
          <el-radio-button value="active">启用</el-radio-button>
        </el-radio-group>
      </div>
    </el-form>
    <template #footer>
      <el-button type="primary" :loading="loading" :disabled="!canSubmit" @click="submit">保存</el-button>
      <el-button @click="$emit('end')">取消</el-button>
    </template>
  </admin-dialog-content>
</template>

<script setup>
import { ref, computed } from 'vue'
import * as textbookApi from '@/api/ai/textbook-api'
import message from '@/utils/message'

const props = defineProps(['row'])
const emits = defineEmits(['end', 'success'])

const loading = ref(false)
const postData = ref({
  id: props.row?.id,
  name: props.row?.name || '',
  title: props.row?.title || '',
  content: props.row?.content || '',
  status: props.row?.status || 'draft'
})

/** 粗略估算：中文按 1 字 ≈ 0.6 token，与后端 jtokkit 结果同量级 */
const tokenCount = computed(() => Math.round((postData.value.content || '').length * 0.6))
const canSubmit = computed(
  () => postData.value.name.trim() && postData.value.content.trim() && tokenCount.value <= 3000
)

async function submit() {
  loading.value = true
  try {
    if (postData.value.id) {
      await textbookApi.editTextbook(postData.value)
    } else {
      await textbookApi.addTextbook(postData.value)
    }
    message.success('已保存')
    emits('success')
    emits('end')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
