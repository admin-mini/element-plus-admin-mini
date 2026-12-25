<template>
  <div class="admin-view">
    <admin-table :api="skillApi.getSkillPage" @init="tableInit">
      <template #search>
        <el-form ref="queryFrom" @submit.prevent="$table.search" label-width="auto" :model="$table.query">
          <admin-grid :cols="4" :x-gap="20">
            <el-form-item label="编码/名称" prop="searchKey">
              <el-input v-model="$table.query.searchKey" clearable />
            </el-form-item>
            <el-form-item label="执行类型" prop="executorType">
              <el-select v-model="$table.query.executorType" clearable placeholder="全部">
                <el-option label="Java 内置" value="JAVA" />
                <el-option label="界面引导" value="FRONTEND" />
                <el-option label="HTTP" value="HTTP" />
                <el-option label="MCP" value="MCP" />
              </el-select>
            </el-form-item>
            <el-form-item label="状态" prop="enabled">
              <el-select v-model="$table.query.enabled" clearable placeholder="全部">
                <el-option label="已启用" :value="1" />
                <el-option label="已停用" :value="0" />
              </el-select>
            </el-form-item>
            <el-form-item label="风险等级" prop="riskLevel">
              <el-select v-model="$table.query.riskLevel" clearable placeholder="全部">
                <el-option label="L0 只读" value="L0" />
                <el-option label="L1 界面" value="L1" />
                <el-option label="L2 写入" value="L2" />
                <el-option label="L3 系统" value="L3" />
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

      <template #filterTable>
        <el-table-column prop="name" label="技能编码" min-width="220" show-overflow-tooltip />
        <el-table-column prop="displayName" label="名称" min-width="140" />
        <el-table-column label="来源" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.source === 'BUILTIN' ? '' : 'warning'" size="small">
              {{ row.source === 'BUILTIN' ? '内置' : '租户' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="执行类型" width="110" align="center">
          <template #default="{ row }">{{ executorLabel(row.executorType) }}</template>
        </el-table-column>
        <el-table-column label="风险" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="riskTagType(row.riskLevel)" size="small">{{ row.riskLevel }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.orphan" type="info" size="small">代码已移除</el-tag>
            <el-tag v-else :type="row.enabled ? 'success' : 'info'" size="small">
              {{ row.enabled ? '已启用' : '已停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="描述完整" width="100" align="center">
          <template #default="{ row }">
            <el-tooltip v-if="!row.descriptionComplete" content="缺少「用途/何时用/何时不用/副作用」四节之一，模型可能选错">
              <el-tag type="warning" size="small">待完善</el-tag>
            </el-tooltip>
            <el-tag v-else type="success" size="small">完整</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="timeoutMs" label="超时(ms)" width="100" align="center" />
        <el-table-column label="操作" width="160">
          <template #default="{ row }">
            <el-space spacer="|">
              <el-link v-if="$p('ai:skill:edit') && !row.orphan" type="primary" @click="handleEdit(row)">
                配置
              </el-link>
              <el-link
                v-if="$p('ai:skill:edit') && !row.orphan"
                type="primary"
                @click="handleToggle(row)"
              >
                {{ row.enabled ? '停用' : '启用' }}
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
import * as skillApi from '@/api/ai/skill-api'

const adminDialog = useAdminDialog()
let $table
function tableInit(table) {
  $table = table
}
function refresh() {
  $table?.getTable()
}

const EXECUTOR_LABELS = {
  JAVA: 'Java 内置',
  FRONTEND: '界面引导',
  HTTP: 'HTTP',
  MCP: 'MCP'
}
function executorLabel(type) {
  return EXECUTOR_LABELS[type] || type
}

function riskTagType(level) {
  return { L0: 'success', L1: '', L2: 'warning', L3: 'danger' }[level] || 'info'
}

function handleEdit(row) {
  adminDialog({
    component: import('./modules/form.vue'),
    props: { row, onSuccess: refresh },
    dialogProps: { title: `配置技能 - ${row.displayName || row.name}`, width: '760px' }
  })
}

function handleToggle(row) {
  const target = !row.enabled
  skillApi
    .saveSkill({ name: row.name, enabled: target })
    .then(() => {
      message.success(target ? '已启用' : '已停用')
      refresh()
    })
    .catch(() => {})
}
</script>
