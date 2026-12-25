<template>
  <admin-dialog-content v-loading="loading">
    <el-form label-position="top">
      <el-form-item label="标题">
        <el-input v-model="title" placeholder="如：CC 防护手册" />
      </el-form-item>
      <el-form-item label="内容（支持 Markdown，按标题自动切块）">
        <el-input
          v-model="content"
          type="textarea"
          :rows="12"
          placeholder="# 章节标题&#10;&#10;正文内容……"
        />
      </el-form-item>
      <el-alert type="info" :closable="false" show-icon
        title="粘贴文本是最快看到效果的方式，建议先用它试一下" />
    </el-form>
    <template #footer>
      <el-button type="primary" :loading="loading" :disabled="!content.trim()" @click="submit">
        入库
      </el-button>
      <el-button @click="$emit('end')">取消</el-button>
    </template>
  </admin-dialog-content>
</template>

<script setup>
import { ref } from 'vue'
import * as kbApi from '@/api/ai/kb-api'
import message from '@/utils/message'

const props = defineProps(['kbId'])
const emits = defineEmits(['end', 'success'])

const title = ref('')
const content = ref('')
const loading = ref(false)

async function submit() {
  loading.value = true
  try {
    const res = await kbApi.pasteDoc({
      kbId: props.kbId,
      title: title.value || '粘贴内容',
      content: content.value
    })
    message.success('已入库，正在解析')
    emits('success', res.data)
    emits('end')
  } finally {
    loading.value = false
  }
}
</script>
