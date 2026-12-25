<template>
  <div class="admin-view kb-page">
    <el-row :gutter="16">
      <el-col :span="6">
        <div class="kb-side">
          <div class="side-head">
            <span>知识库</span>
            <el-button v-if="$p('ai:kb:add')" link type="primary" icon="plus" @click="handleAddKb">
              新建
            </el-button>
          </div>
          <el-menu :default-active="activeKb" @select="selectKb">
            <el-menu-item v-for="k in kbs" :key="k.id" :index="k.id">
              <span>{{ k.name }}</span>
              <el-tag v-if="k.scope === 'official'" size="small" class="official">官方</el-tag>
            </el-menu-item>
          </el-menu>
        </div>
      </el-col>

      <el-col :span="18">
        <div v-if="!activeKb" class="empty-tip">
          <el-empty description="请先选择或新建一个知识库" />
        </div>
        <div v-else>
          <div class="doc-actions">
            <el-upload
              :show-file-list="false"
              :http-request="handleUpload"
              :before-upload="beforeUpload"
              accept=".md,.markdown,.txt,.pdf,.doc,.docx"
            >
              <el-button v-if="$p('ai:doc:add')" type="primary" icon="Upload">上传文件</el-button>
            </el-upload>
            <el-button v-if="$p('ai:doc:add')" icon="Edit" @click="openPaste">粘贴文本</el-button>
          </div>

          <admin-table :api="fetchDocs" :auto-search="false" ref="tableRef" @init="onTableInit">
            <template #filterTable>
              <el-table-column prop="title" label="文档" min-width="200" />
              <el-table-column label="状态" width="110">
                <template #default="{ row }">
                  <el-tag :type="docStatusType(row.status)" size="small">
                    {{ docStatusText(row.status) }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="质检" width="90">
                <template #default="{ row }">
                  <el-tag v-if="row.qualityFlag" :type="row.qualityFlag === 'ok' ? 'success' : 'warning'"
                          size="small">
                    {{ row.qualityFlag === 'ok' ? '良好' : '注意' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="chunkCount" label="切片" width="80" align="center" />
              <el-table-column label="操作" width="210">
                <template #default="{ row }">
                  <el-space spacer="|">
                    <el-link v-if="row.status === 'ready'" type="primary" @click="handleProbe(row)">
                      测 8 问
                    </el-link>
                    <el-link
                      v-if="$p('ai:doc:add') && !isProcessing(row.status)"
                      type="primary"
                      @click="handleEdit(row)"
                    >
                      编辑
                    </el-link>
                    <el-link v-if="$p('ai:doc:delete')" type="danger" @click="handleDelDoc(row)">
                      删除
                    </el-link>
                  </el-space>
                </template>
              </el-table-column>
            </template>
          </admin-table>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import * as kbApi from '@/api/ai/kb-api'
import useAdminDialog from '@/plugins/use-admin-dialog'
import message from '@/utils/message'

const adminDialog = useAdminDialog()
const kbs = ref([])
const activeKb = ref('')
const tableRef = ref()
let $table

async function loadKbs() {
  const res = await kbApi.getKbList()
  kbs.value = res.data || []
  if (!activeKb.value && kbs.value.length) selectKb(String(kbs.value[0].id))
}

function selectKb(id) {
  activeKb.value = String(id)
  $table?.search()
}

function onTableInit(table) {
  $table = table
}

const fetchDocs = (params) =>
  kbApi.getDocPage({ ...params, kbId: activeKb.value })

const docStatusMap = {
  uploaded: ['info', '待处理'],
  parsing: ['warning', '解析中'],
  chunking: ['warning', '切块中'],
  indexing: ['warning', '索引中'],
  ready: ['success', '就绪'],
  failed: ['danger', '失败']
}
const docStatusType = (s) => docStatusMap[s]?.[0] || 'info'
const docStatusText = (s) => docStatusMap[s]?.[1] || s
/** 解析中：不允许编辑/重复上传，避免两次解析互相覆盖 */
const isProcessing = (s) => ['parsing', 'chunking', 'indexing'].includes(s)

function beforeUpload(file) {
  if (file.size > 50 * 1024 * 1024) {
    message.error('文件不能超过 50MB')
    return false
  }
  return true
}

async function handleUpload({ file }) {
  const res = await kbApi.uploadDoc(activeKb.value, file.raw || file)
  if (res.code !== 200) {
    message.error(res.msg || '上传失败')
    return
  }
  message.success(res.data.duplicated ? '文件已存在，直接复用' : '已上传，正在解析')
  pollDocStatus(res.data.docId)
  $table?.getTable()
}

function pollDocStatus(docId) {
  let tries = 0
  const timer = setInterval(async () => {
    tries++
    try {
      const res = await kbApi.getDocStatus(docId)
      const st = res.data?.status
      if (st === 'ready' || st === 'failed' || tries > 60) {
        clearInterval(timer)
        $table?.getTable()
        if (st === 'ready') {
          message.success('解析完成')
        } else if (st === 'failed') {
          message.error(`解析失败：${res.data?.errorReason || '未知原因'}`)
        }
      }
    } catch (e) {
      clearInterval(timer)
    }
  }, 2000)
}

function openPaste() {
  adminDialog({
    component: import('./modules/paste.vue'),
    props: { kbId: activeKb.value, onSuccess: () => $table?.getTable() },
    dialogProps: { title: '粘贴文本入库', width: '620px' }
  })
}

function handleAddKb() {
  adminDialog({
    component: import('./modules/kb-form.vue'),
    props: { onSuccess: loadKbs },
    dialogProps: { title: '新建知识库', width: '460px' }
  })
}

function handleProbe(row) {
  adminDialog({
    component: import('./modules/probe.vue'),
    props: { docId: row.id, title: row.title },
    dialogProps: { title: `文档探针 - ${row.title}`, width: '720px', top: '6vh' }
  })
}

function handleEdit(row) {
  adminDialog({
    component: import('./modules/edit.vue'),
    props: {
      docId: row.id,
      title: row.title,
      onSuccess: (docId) => {
        $table?.getTable()
        pollDocStatus(docId)
      }
    },
    dialogProps: { title: `编辑文档 - ${row.title}`, width: '760px', top: '6vh' }
  })
}

function handleDelDoc(row) {
  message
    .syncConfirm(`确定删除「${row.title}」及其切片？原文件也会一并删除。`, () => kbApi.deleteDoc([row.id]))
    .then(() => {
      message.success('已删除')
      $table?.getTable()
    })
    .catch(() => {})
}

onMounted(loadKbs)
</script>

<style lang="scss" scoped>
.kb-side {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  height: calc(100vh - 180px);
  overflow: auto;
  .side-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    font-weight: 600;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  .official {
    margin-left: 6px;
  }
}
.doc-actions {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
}
.empty-tip {
  padding-top: 80px;
}
</style>
