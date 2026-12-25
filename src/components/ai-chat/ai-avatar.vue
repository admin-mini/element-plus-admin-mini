<template>
  <el-avatar
    :size="size"
    :src="src || undefined"
    :style="src ? {} : fallbackStyle"
    class="ai-avatar"
    @error="onError"
  >
    <!-- 无图 / 加载失败：首字 + 按名字哈希取色 -->
    <span v-if="!imageBroken" class="initials">{{ initial }}</span>
  </el-avatar>
</template>

<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  /** 头像地址；空则直接用首字 */
  src: { type: String, default: '' },
  /** 用于取首字和配色的名称 */
  name: { type: String, default: '' },
  size: { type: Number, default: 32 }
})

const imageBroken = ref(false)

watch(
  () => props.src,
  () => {
    imageBroken.value = false
  }
)

const showImage = computed(() => !!props.src && !imageBroken.value)

function onError() {
  imageBroken.value = true
}

/** 首字：中文取第一个字，英文取首字母大写 */
const initial = computed(() => {
  const n = (props.name || '').trim()
  if (!n) return '?'
  const ch = n[0]
  return /[a-z]/i.test(ch) ? ch.toUpperCase() : ch
})

/**
 * 兜底配色：按名称哈希到固定色板。
 * 同一助手永远同一颜色，不会随机跳。
 */
const PALETTE = [
  '#5B8FF9', '#5AD8A6', '#5D7092', '#F6BD16',
  '#E8684A', '#6DC8EC', '#9270CA', '#FF9D4D'
]

const fallbackStyle = computed(() => {
  const n = props.name || ''
  let hash = 0
  for (let i = 0; i < n.length; i++) {
    hash = (hash * 31 + n.charCodeAt(i)) >>> 0
  }
  const color = PALETTE[hash % PALETTE.length]
  return {
    background: color,
    color: '#fff',
    fontWeight: 600,
    fontSize: `${Math.max(12, Math.round(props.size * 0.42))}px`
  }
})

// 图片存在时不渲染首字；用 showImage 控制 src
const src = computed(() => (showImage.value ? props.src : ''))
</script>

<style scoped>
.ai-avatar {
  flex-shrink: 0;
}
.initials {
  line-height: 1;
}
</style>
