<script setup lang="ts">
import { computed, ref } from 'vue'
import { useHub } from '../store'
import { code, titleOf } from '../workflow'
import Empty from '../components/Empty.vue'
import FormFooter from '../components/FormFooter.vue'
import SearchBox from '../components/SearchBox.vue'
const { id } = defineProps<{ id: number }>()
const hub = useHub()
const old = hub.s.claims.find((c) => c.projectId === id && c.applicant === hub.s.me.id)
const ids = ref(hub.s.evidence.filter((e) => e.claimId === old?.id).map((e) => e.leadId))
const reason = ref(old?.reason || '')
const query = ref('')
const personal = computed(() =>
  hub.s.leads.filter(
    (l) =>
      l.author === hub.s.me.id && [l.customer, l.content, code(l.id)].join(' ').includes(query.value.trim())
  )
)
</script>
<template>
  <form
    @submit.prevent="
      hub.send({ type: 'apply', projectId: id, ids, reason, revision: old?.revision }, '申请已进入初审')
    "
  >
    <div class="note">{{ hub.s.projects.find((p) => p.id === id)?.name }}</div>
    <h3>选择本人线索 · 已选 {{ ids.length }} 条</h3>
    <SearchBox v-model="query" placeholder="搜索本人线索，包括已办结的记录" />
    <div class="choices">
      <label v-for="l in personal" :key="l.id" class="selection">
        <input v-model="ids" type="checkbox" :value="l.id" />
        <span class="task-text">
          <strong>{{ titleOf(l) }}</strong>
          <small>{{ l.customer }} · {{ l.created.slice(0, 10) }}</small>
        </span>
      </label>
      <Empty v-if="!personal.length">没有匹配的本人线索</Empty>
    </div>
    <label>
      贡献说明 *
      <textarea v-model="reason" name="reason" maxlength="3000" required rows="4" />
    </label>
    <FormFooter :label="old ? '补充并重新提交' : '提交申请'" :disabled="!ids.length" />
  </form>
</template>
