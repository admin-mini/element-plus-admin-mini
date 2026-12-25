<template>
  <admin-dialog-content v-loading="loading">
    <el-form ref="postForm" label-position="top" :model="postData" :rules="rules">
      <el-form-item label="助手名称" prop="name" :rules="[$rules.required]">
        <el-input v-model="postData.name" maxlength="128" show-word-limit />
      </el-form-item>
      <el-form-item label="编码（留空自动生成）">
        <el-input v-model="postData.code" maxlength="64" placeholder="a_xxxxxxxx" />
      </el-form-item>
      <el-form-item label="场景">
        <el-select v-model="postData.scene" style="width: 100%">
          <el-option label="通用" value="general" />
          <el-option label="客服" value="service" />
          <el-option label="运维" value="ops" />
        </el-select>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button type="primary" :loading="loading" @click="submitForm(postForm)">确定</el-button>
      <el-button @click="emits('end')">取消</el-button>
    </template>
  </admin-dialog-content>
</template>

<script setup>
import { ref } from 'vue'
import * as assistantApi from '@/api/ai/assistant-api'
import message from '@/utils/message'

const emits = defineEmits(['end', 'success'])
const postForm = ref()
const loading = ref(false)
const postData = ref({ name: '', code: '', scene: 'general' })
const rules = {}

function submitForm(formRef) {
  formRef.validate((valid) => {
    if (!valid) return
    loading.value = true
    assistantApi
      .addAssistant(postData.value)
      .then((res) => {
        message.success('创建成功')
        emits('success', res.data)
        emits('end')
      })
      .finally(() => {
        loading.value = false
      })
  })
}
</script>
