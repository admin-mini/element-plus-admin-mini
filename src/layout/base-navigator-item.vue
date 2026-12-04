<script setup>
import { useRouter } from 'vue-router'
import { computed } from "vue"
import { isExternal, isHttp } from '@/utils/validate'
const props = defineProps({ route: Object })
const router = useRouter()
const currentRoute = computed(() => {
  if (!props.route.children || props.route.children.length === 0) {
    return props.route
  }
  if (props.route.children.length == 1) {

    return props.route.children[0]
  }
  return props.route
})
function resolvePath(route) {
  if (isExternal(route.path)) {
    return ''
  }
  try {
    return router.resolve(route).fullPath
  } catch (e) {
    return route.path
  }
}
function openRoute(_route) {
  if (isExternal(_route.path)) {
    window.open(_route.path, '_blank')
  }
}
</script>
<template>
  <!-- 文字放 #title 插槽、图标放默认插槽：
       折叠时 Element Plus 自动隐藏 title 并把它作为悬浮提示，图标保留 -->
  <el-menu-item :index="resolvePath(currentRoute)" v-if="!currentRoute.children" @click="openRoute(currentRoute)">
    <svg-icon :name="currentRoute.meta.icon" v-if="currentRoute.meta?.icon && currentRoute.meta.icon != '#'"></svg-icon>
    <template #title>
      <span>{{ currentRoute.meta?.title }}</span>
    </template>
  </el-menu-item>
  <el-sub-menu v-else popper-class="admin-sub-menu" :index="resolvePath(currentRoute)" :show-timeout="0"
    :hide-timeout="0" :popper-offset="0">
    <!-- 折叠时 .el-menu--collapse 会隐藏 .el-sub-menu__title>span，故文字必须包 span -->
    <template #title>
      <svg-icon :name="currentRoute.meta.icon"
        v-if="currentRoute.meta?.icon && currentRoute.meta.icon != '#'"></svg-icon>
      <span>{{ currentRoute.meta?.title }}</span>
    </template>
    <base-navigator-item :route="routeChild" v-for="routeChild in currentRoute.children"
      :key="routeChild.meta?.key"></base-navigator-item>
  </el-sub-menu>
</template>
