<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight } from '@lucide/vue'
import { useHub } from '../store'
import { duty } from '../workflow'
import leadFlow from '../assets/leads.svg?no-inline'
import projectFlow from '../assets/claims.svg?no-inline'
import Tabs from './Tabs.vue'
const hub = useHub()
const tab = ref(new URLSearchParams(location.search).get('guide') === 'project' ? '项目公示后' : '日常报线索')
const project = computed(() => tab.value === '项目公示后')
</script>
<template>
  <div class="guide">
    <div class="between">
      <strong>{{ hub.s.me.name }} · {{ hub.s.me.areaName }}</strong>
      <button class="link" @click="hub.open({ kind: '切换身份' })">
        切换身份
        <ChevronRight />
      </button>
    </div>
    <p>{{ duty(hub.s.me) }}。</p>
    <Tabs v-model="tab" :items="['日常报线索', '项目公示后']" />
    <img
      :src="project ? projectFlow : leadFlow"
      :alt="
        project
          ? '沈嘉禾公示项目。苏清禾申请关联，沈嘉禾初审相关性，贺云川复核贡献。退回补充后重新初审。'
          : '苏清禾登记，林知夏接收并办结。缺信息才请江一帆核实，回复后交回林知夏。苏清禾在我提交的线索中看反馈。'
      "
    />
    <p>
      {{
        project
          ? '项目在公司立项后才用这张图。办结过的线索也能申请，确认有关不代表一定认定贡献。'
          : '第一次只试苏清禾和林知夏。提交、答复、查看反馈，走到这里就完成了。'
      }}
    </p>
    <small>图中是东部协作区的示例分工，实际经办人见线索详情。</small>
  </div>
</template>
