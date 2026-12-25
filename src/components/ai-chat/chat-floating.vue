<template>
  <div class="ai-floating" :class="position">
    <!-- 悬浮按钮：抽屉关闭时显示 -->
    <el-button
      v-if="!open"
      class="floating-btn"
      type="primary"
      circle
      size="large"
      @click="open = true"
    >
      <el-icon :size="22"><ChatDotRound v-if="!icon" /><component v-else :is="icon" /></el-icon>
    </el-button>

    <chat-drawer v-model:open="open" :base-width="drawerWidth" @cite-click="$emit('cite-click', $event)" />
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import ChatDrawer from './chat-drawer.vue'

const props = defineProps({
  position: { type: String, default: 'bottom-right' },
  drawerWidth: { type: Number, default: 600 },
  icon: { type: String, default: '' },
  defaultOpen: { type: Boolean, default: false }
})

defineEmits(['cite-click'])

const open = ref(props.defaultOpen)
</script>

<style lang="scss" scoped>
.ai-floating {
  position: fixed;
  z-index: 1999;

  &.bottom-right {
    right: 24px;
    bottom: 24px;
  }
  &.bottom-left {
    left: 24px;
    bottom: 24px;
  }
  &.right-center {
    right: 24px;
    top: 50%;
    transform: translateY(-50%);
  }

  .floating-btn {
    width: 52px;
    height: 52px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
  }
}
</style>
