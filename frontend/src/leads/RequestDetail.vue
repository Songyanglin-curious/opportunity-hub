<script setup lang="ts">
import { ref } from 'vue'
import { requestProgress } from '../progress'
import { code, titleOf } from '../workflow'
import { useHub } from '../store'
import FormFooter from '../components/FormFooter.vue'
import Badge from '../components/Badge.vue'
import Flow from '../components/Flow.vue'
const { id } = defineProps<{ id: number }>()
const hub = useHub()
const request = hub.s.requests.find((r) => r.id === id)!
const body = ref('')
</script>
<template>
  <div class="detail">
    <Badge :text="request.replied ? '已回复' : '核实中'" />
    <h2>{{ request.question }}</h2>
    <Flow :flow="requestProgress(hub.s, request)" />
    <button v-for="n in request.ids" :key="n" class="link" @click="hub.open({ kind: '线索详情', id: n })">
      {{ code(n) }} · {{ titleOf(hub.s.leads.find((l) => l.id === n)!) }}
    </button>
    <div v-if="request.answer" class="note">
      <b>核实回复 · {{ request.replied?.slice(0, 16) }}</b>
      <p>{{ request.answer }}</p>
    </div>
    <form
      v-else-if="hub.s.me.id === request.assignee"
      @submit.prevent="hub.send({ type: 'reply', id, body }, '已回复，关联线索已回到待研判列表')"
    >
      <label>
        核实结果 *
        <textarea v-model="body" name="body" required rows="5" maxlength="3000" />
      </label>
      <FormFooter label="提交回复" />
    </form>
  </div>
</template>
