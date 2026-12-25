<template>
  <div class="admin-view">
    <admin-table :api="textbookApi.getTextbookPage" @init="tableInit">
      <template #search>
        <el-form ref="queryFrom" @submit.prevent="$table.search" label-width="auto" :model="$table.query">
          <admin-grid :cols="4" :x-gap="20">
            <el-form-item label="名称/标题" prop="searchKey">
              <el-input v-model="$table.query.searchKey" clearable />
            </el-form-item>
            <el-form-item label="状态" prop="status">
              <el-select v-model="$table.query.status" clearable placeholder="全部">
                <el-option label="草稿" value="draft" />
                <el-option label="启用" value="active" />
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
        <el-button v-if="$p('ai:textbook:add')" type="primary" icon="plus" @click="handleAdd">
          新建教材
        </el-button>
      </template>

      <template #filterTable>
        <el-table-column prop="name" label="名称" min-width="150" />
        <el-table-column prop="title" label="标题" min-width="150" />
        <el-table-column prop="tokenCount" label="Tokens" width="100" align="center">
          <template #default="{ row }">
            <span :class="{ over: row.tokenCount > 3000 }">{{ row.tokenCount || 0 }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status === 'active' ? 'success' : 'info'" size="small">
              {{ row.status === 'active' ? '启用' : '草稿' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="version" label="版本" width="70" align="center" />
        <el-table-column prop="updateTime" label="更新时间" width="170" />
        <el-table-column label="操作" width="220">
          <template #default="{ row }">
            <el-space spacer="|">
              <el-link v-if="$p('ai:textbook:edit')" type="primary" @click="handleEdit(row)">
                编辑
              </el-link>
              <el-link v-if="$p('ai:textbook:edit')" type="primary" @click="handleToggle(row)">
                {{ row.status === 'active' ? '停用' : '启用' }}
              </el-link>
              <el-link v-if="$p('ai:textbook:delete')" type="danger" @click="handleDel(row)">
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
import * as textbookApi from '@/api/ai/textbook-api'

const adminDialog = useAdminDialog()
let $table
function tableInit(table) {
  $table = table
}
function refresh() {
  $table?.getTable()
}

function handleAdd() {
  adminDialog({
    component: import('./modules/form.vue'),
    props: { onSuccess: refresh },
    dialogProps: { title: '新建教材', width: '700px' }
  })
}

function handleEdit(row) {
  adminDialog({
    component: import('./modules/form.vue'),
    props: { row, onSuccess: refresh },
    dialogProps: { title: `编辑教材 - ${row.name}`, width: '700px' }
  })
}

function handleToggle(row) {
  const target = row.status === 'active' ? 'draft' : 'active'
  textbookApi
    .toggleTextbook({ id: row.id, status: target })
    .then(() => {
      message.success(target === 'active' ? '已启用' : '已停用')
      refresh()
    })
    .catch(() => {})
}

function handleDel(row) {
  message
    .syncConfirm(`确定删除「${row.name}」？被助手引用的教材不能删除。`, () =>
      textbookApi.deleteTextbook([row.id])
    )
    .then(refresh)
    .catch(() => {})
}
</script>

<style scoped>
.over {
  color: var(--el-color-danger);
  font-weight: 600;
}
</style>
