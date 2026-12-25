<template>
  <admin-dialog-content v-loading="loading">
    <el-form label-position="top">
      <el-form-item label="标题">
        <el-input v-model="title" maxlength="255" show-word-limit placeholder="如：CC 防护手册" />
      </el-form-item>
      <el-form-item label="内容（支持 Markdown，按标题自动切块）">
        <el-input
          v-model="content"
          type="textarea"
          :rows="16"
          placeholder="# 章节标题&#10;&#10;正文内容……"
        />
      </el-form-item>

      <el-alert
        v-if="isFileDoc"
        type="warning"
        :closable="false"
        show-icon
        title="这是文件类文档：编辑的是解析出来的文字，原文件不会被改动"
        class="tip"
      />
      <el-alert
        v-else
        type="info"
        :closable="false"
        show-icon
        title="保存后会重新解析并重建切片，已有引用保持不变"
        class="tip"
      />
    </el-form>

    <template #footer>
      <el-button type="primary" :loading="submitting" :disabled="!content.trim()" @click="submit">
        保存并重新解析
      </el-button>
      <el-button @click="$emit('end')">取消</el-button>
    </template>
  </admin-dialog-content>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import * as kbApi from '@/api/ai/kb-api'
import message from '@/utils/message'

const props = defineProps(['docId', 'title'])
const emits = defineEmits(['end', 'success'])

const title = ref(props.title || '')
const content = ref('')
const loading = ref(false)
const submitting = ref(false)
// 文件类文档：raw_text 是从原件抽取的文字，编辑它不会改动原件
const isFileDoc = ref(false)

async function load() {
  loading.value = true
  try {
    const [contentRes, statusRes] = await Promise.all([
      kbApi.getDocContent(props.docId),
      kbApi.getDocStatus(props.docId)
    ])
    content.value = contentRes.data || ''
    isFileDoc.value = statusRes.data?.sourceType === 'file'
    if (!title.value) title.value = statusRes.data?.title || ''
  } finally {
    loading.value = false
  }
}

async function submit() {
  submitting.value = true
  try {
    await kbApi.editDoc({
      docId: props.docId,
      title: title.value,
      content: content.value
    })
    message.success('已保存，正在重新解析')
    emits('success', props.docId)
    emits('end')
  } finally {
    submitting.value = false
  }
}

onMounted(load)
</script>

<style lang="scss" scoped>
.tip {
  margin-top: 4px;
}
</style>
