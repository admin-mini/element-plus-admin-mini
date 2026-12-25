<template>
  <div class="admin-view">
    <admin-table :api="assistantApi.getAssistantPage" @init="tableInit">
      <template #search>
        <el-form ref="queryFrom" @submit.prevent="$table.search" label-width="auto" :model="$table.query">
          <admin-grid :cols="4" :x-gap="20">
            <el-form-item label="名称/编码" prop="searchKey">
              <el-input v-model="$table.query.searchKey" clearable />
            </el-form-item>
            <el-form-item label="状态" prop="status">
              <el-select v-model="$table.query.status" clearable placeholder="全部">
                <el-option label="草稿" value="draft" />
                <el-option label="已编译" value="compiled" />
                <el-option label="已发布" value="published" />
                <el-option label="已下线" value="deprecated" />
              </el-select>
            </el-form-item>
            <template #last>
              <el-button native-type="submit" type="primary" icon="Search" :loading="$table.loading">
                搜索
              </el-button>
            </template>
          </admin-grid>
        </el-form>
      </template>

      <template #btn>
        <el-button v-if="$p('ai:assistant:add')" type="primary" icon="plus" @click="handleAdd">
          新建助手
        </el-button>
      </template>

      <template #filterTable>
        <el-table-column type="selection" width="55" />
        <el-table-column prop="name" label="名称" min-width="160" />
        <el-table-column prop="code" label="编码" width="140" />
        <el-table-column prop="scene" label="场景" width="100" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="calls7d" label="近7天调用" width="110" align="center" />
        <el-table-column prop="createTime" label="创建时间" width="170" />
        <el-table-column label="操作" width="280">
          <template #default="{ row }">
            <el-space spacer="|">
              <el-link v-if="$p('ai:assistant:edit')" type="primary" @click="handleEdit(row)">
                配置
              </el-link>
              <el-link v-if="$p('ai:assistant:compile')" type="primary" @click="handleCompile(row)">
                体检
              </el-link>
              <el-link v-if="$p('ai:assistant:publish')" type="primary" @click="handlePublish(row)">
                发布
              </el-link>
              <el-link v-if="$p('ai:assistant:preview')" type="primary" @click="handlePreview(row)">
                试聊
              </el-link>
              <el-link v-if="$p('ai:assistant:delete')" type="danger" @click="handleDel(row)">
                删除
              </el-link>
            </el-space>
          </template>
        </el-table-column>
      </template>
    </admin-table>
  </div>
</template>

<script setup>
import useAdminDialog from '@/plugins/use-admin-dialog'
import message from '@/utils/message'
import * as assistantApi from '@/api/ai/assistant-api'

const adminDialog = useAdminDialog()
let $table
function tableInit(table) {
  $table = table
}
function refresh() {
  $table?.getTable()
}

const statusMap = {
  draft: ['info', '草稿'],
  compiled: ['warning', '已编译'],
  published: ['success', '已发布'],
  deprecated: ['danger', '已下线']
}
const statusType = (s) => statusMap[s]?.[0] || 'info'
const statusText = (s) => statusMap[s]?.[1] || s

function handleAdd() {
  adminDialog({
    component: import('./modules/form.vue'),
    props: { onSuccess: refresh },
    dialogProps: { title: '新建助手', width: '520px' }
  })
}

function handleEdit(row) {
  adminDialog({
    component: import('./modules/wizard.vue'),
    props: { assistant: row, onSuccess: refresh },
    dialogProps: { title: `配置助手 - ${row.name}`, width: '1100px', top: '4vh' }
  })
}

function handleCompile(row) {
  adminDialog({
    component: import('./modules/lint.vue'),
    props: { assistantId: row.id },
    dialogProps: { title: `体检结果 - ${row.name}`, width: '760px' }
  })
}

function handlePublish(row) {
  message
    .syncConfirm(`确定发布「${row.name}」？发布前会自动跑评测。`, () =>
      assistantApi.publishAssistant({ assistantId: row.id })
    )
    .then((res) => {
      const d = res?.data
      if (d && d.blocked) {
        message.warning(`发布被阻断：${d.reason}`)
      } else {
        message.success(`发布成功，版本 v${d?.versionNo ?? ''}`)
      }
      refresh()
    })
    .catch(() => {})
}

function handlePreview(row) {
  adminDialog({
    component: import('@/components/ai-chat/chat-dialog.vue'),
    props: { assistantCode: row.code, assistantId: row.id, title: `试聊 - ${row.name}`, preview: true },
    dialogProps: { title: `试聊 - ${row.name}`, width: '720px', direction: 'rtl' },
    dialogType: 'drawer'
  })
}

function handleDel(row) {
  message
    .syncConfirm(`确定删除「${row.name}」？版本与会话历史会保留。`, () =>
      assistantApi.deleteAssistant([row.id])
    )
    .then(refresh)
    .catch(() => {})
}
</script>
