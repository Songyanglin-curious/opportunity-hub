<script setup lang="ts">
import { ref, reactive } from 'vue'
import type { Lead, Material } from '../domain'
import { titleOf } from '../workflow'
import { useHub } from '../store'
import FormFooter from '../components/FormFooter.vue'

const { lead } = defineProps<{ lead?: Lead }>()
const hub = useHub()
const receiver = hub.s.members.find((m) => m.primaryOwner)
const key = 'hub:lead-draft:' + hub.s.me.id
const draft = reactive({ customer: '', content: '', background: '', tags: '', occurred: hub.s.today })
if (!lead) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || '{}')
    for (const field of Object.keys(draft) as (keyof typeof draft)[]) {
      if (typeof saved[field] === 'string') draft[field] = saved[field]
    }
  } catch {
    /* Storage may be disabled. */
  }
}
const expanded = !!(draft.background || draft.tags)
const error = ref('')
const loading = ref(false)
const input = ref<HTMLInputElement>()
function save() {
  try {
    sessionStorage.setItem(key, JSON.stringify(draft))
    hub.open(null)
    hub.notify('文字草稿已保存在当前标签页')
  } catch {
    error.value = '当前浏览器不允许暂存草稿。'
  }
}
async function submit() {
  if (loading.value || hub.busy) return
  const file = input.value?.files?.[0]
  const content = draft.content.trim()
  if (!content) return (error.value = '请填写具体内容。')
  if (file && (!file.size || file.size > 2097152)) return (error.value = '请选择非空且不超过 2 MB 的文件。')
  error.value = ''
  loading.value = true
  try {
    let material: Material | undefined
    if (file) {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1])
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      if (!input.value?.isConnected) return
      material = { name: file.name, base64 }
    }
    if (lead) {
      await hub.send(
        { type: 'append', lead: { id: lead.id, revision: lead.revision }, body: content, material },
        '已追加说明'
      )
    } else if (
      await hub.send(
        { type: 'submit', ...draft, occurred: draft.occurred || hub.s.today, content, material },
        receiver ? '线索已交给' + receiver.name + '处理' : '线索已提交'
      )
    ) {
      try {
        sessionStorage.removeItem(key)
      } catch {
        /* No stored draft. */
      }
    }
  } catch {
    error.value = '读取附件失败，请重新选择。'
  } finally {
    loading.value = false
  }
}
</script>
<template>
  <form @submit.prevent="submit">
    <div v-if="lead" class="note">{{ titleOf(lead) }}</div>
    <label v-else>
      客户或相关单位
      <input v-model="draft.customer" name="customer" maxlength="120" placeholder="输入客户名称（选填）" />
    </label>
    <label>
      {{ lead ? '补充内容' : '线索内容' }} *
      <textarea
        v-model="draft.content"
        required
        name="content"
        maxlength="3000"
        rows="6"
        :placeholder="
          lead ? '记录新增信息或更正说明' : '记录听到的需求或看到的问题，暂时不清楚的可以留待核实。'
        "
      />
      <small v-if="!lead && receiver">
        {{
          receiver.id === hub.s.me.id
            ? '你是默认经办人，提交后这条线索会出现在你的待办里。'
            : '提交后由' + receiver.name + '处理，在「线索中心 → 我提交的」看答复。'
        }}
      </small>
    </label>
    <details v-if="!lead" :open="expanded">
      <summary>
        更多信息
        <small>选填</small>
      </summary>
      <label>
        获知日期
        <input v-model="draft.occurred" type="date" name="occurred" :max="hub.s.today" />
      </label>
      <label>
        来源与背景
        <input
          v-model="draft.background"
          name="background"
          maxlength="3000"
          placeholder="如客户回访、方案交流会"
        />
      </label>
      <label>
        标签
        <input v-model="draft.tags" name="tags" maxlength="200" placeholder="如设备运维、数据接入" />
      </label>
    </details>
    <label>
      补充材料
      <input ref="input" type="file" name="file" />
      <small>单个文件不超过 2 MB。演示环境仅使用虚构或脱敏材料。</small>
    </label>
    <div v-if="error" role="alert" class="error">{{ error }}</div>
    <FormFooter :label="lead ? '追加说明' : '提交线索'" :disabled="loading">
      <button v-if="!lead" type="button" class="btn draft" :disabled="loading" @click="save">暂存文字</button>
    </FormFooter>
  </form>
</template>
