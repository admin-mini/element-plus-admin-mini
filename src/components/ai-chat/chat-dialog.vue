<template>
  <admin-dialog-content>
    <chat-panel
      :assistant-code="assistantCode"
      :mode="'compact'"
      :height="panelHeight"
      :title="title"
      :preview="preview"
      :assistant-id="assistantId"
      :suggestions="suggestions"
      @cite-click="$emit('cite-click', $event)"
    />
    <template #footer>
      <el-button @click="$emit('end')">关闭</el-button>
    </template>
  </admin-dialog-content>
</template>

<script setup>
import ChatPanel from './chat-panel.vue'

defineProps({
  assistantCode: { type: String, required: true },
  title: { type: String, default: 'AI 助手' },
  preview: { type: Boolean, default: false },
  assistantId: { type: [String, Number], default: null },
  panelHeight: { type: String, default: '560px' },
  suggestions: { type: Array, default: () => [] }
})

defineEmits(['end', 'cite-click'])
</script>
