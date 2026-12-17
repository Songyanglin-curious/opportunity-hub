<script setup lang="ts">
import { ref } from 'vue'
import { actions, dayAfter, type Lead, type Operation } from '../domain'
import { useHub } from '../store'
import { code, titleOf } from '../workflow'
import FormFooter from '../components/FormFooter.vue'
const { leads, op } = defineProps<{ leads: Lead[]; op: Operation }>()
const hub = useHub()
const ask = op === 'ask'
const label = {
  close: '办结反馈',
  reopen: '重新开启原因',
  tag: '标签（替换原标签）',
  assign: '转交说明',
  defer: '复看原因',
  ask: '需要核实的问题',
}[op]
const body = ref(op === 'tag' && leads.length === 1 ? leads[0].tags : '')
const date = ref(dayAfter(hub.s.today, ask ? 3 : 7))
const target = ref<number | ''>('')
function submit() {
  void hub.send(
    {
      type: 'process',
      op,
      body: body.value,
      leads: leads.map(({ id, revision }) => ({ id, revision })),
      target: target.value || undefined,
      date: ask || op === 'defer' ? date.value : undefined,
    },
    ask ? '已创建一份协作请求' : '已处理 ' + leads.length + ' 条线索'
  )
}
</script>
<template>
  <form @submit.prevent="submit">
    <div class="note">
      <b>{{ actions[op] }} · {{ leads.length }} 条线索</b>
      <p v-for="l in leads" :key="l.id">{{ code(l.id) }}　{{ titleOf(l) }}</p>
    </div>
    <label v-if="ask || op === 'assign'">
      {{ ask ? '协作人' : '新经办人' }} *
      <select v-model="target" name="target" required>
        <option value="">请选择人员</option>
        <option
          v-for="m in hub.s.members.filter((m) => m.permissions.includes(ask ? 'assist' : 'review'))"
          :key="m.id"
          :value="m.id"
        >
          {{ m.name }}
        </option>
      </select>
    </label>
    <label v-if="ask || op === 'defer'">
      {{ ask ? '答复期限' : '复看日期' }} *
      <input
        v-model="date"
        type="date"
        name="date"
        required
        :min="ask ? hub.s.today : dayAfter(hub.s.today, 1)"
      />
    </label>
    <label>
      {{ label }} *
      <textarea v-model="body" name="body" required :maxlength="op === 'tag' ? 200 : 3000" rows="4" />
      <small>
        {{
          ask
            ? '协作人将收到一份问题，请提供必要背景。'
            : op === 'assign'
              ? '经办人可见转交说明。'
              : '对应提交人可以看到这段内容。'
        }}
      </small>
    </label>
    <FormFooter :label="actions[op]" />
  </form>
</template>
