<script setup lang="ts">
import { computed } from 'vue'
import { CheckCheck } from '@lucide/vue'
import { useHub } from '../store'
import Trend from '../components/Trend.vue'
import Badge from '../components/Badge.vue'
const hub = useHub()
const total = computed(() => hub.s.stats!.days.reduce((a, d) => a + d.total, 0))
const tiles = computed(() => {
  const data = hub.s.stats!
  return {
    '登记线索': total.value,
    '协作请求': data.requests,
    '关联申请': data.applications,
    '确认关联': data.related,
    '贡献人数': data.recognized,
  }
})
const stages = computed(() =>
  ['待研判', '核实中', '待复看', '已办结'].map((status) => ({
    status,
    total: hub.s.stats!.stages.find((d) => d.status === status)?.total || 0,
  }))
)
</script>
<template>
  <div class="metrics">
    <div v-for="(value, key) in tiles" :key="key" class="card metric">
      <span class="metric-top">{{ key }}</span>
      <div class="metric-base">
        <strong>{{ value }}</strong>
      </div>
    </div>
  </div>
  <div class="columns">
    <Trend long />
    <section class="card pad">
      <h2>办理进度</h2>
      <div v-for="stage in stages" :key="stage.status" class="progress">
        <div class="between">
          <Badge :text="stage.status" />
          <strong>{{ stage.total }}</strong>
        </div>
        <progress :max="total || 1" :value="stage.total" />
      </div>
    </section>
  </div>
  <section class="card pad">
    <h2>
      <CheckCheck />
      统计口径
    </h2>
    <p>
      统计整个{{
        hub.s.me.areaName
      }}的记录。多条线索共用一份协作时只计一次请求。确认关联按初审通过的线索与项目关系计数，退回补充的申请暂不计入。贡献人数按获认定的人员去重。
    </p>
  </section>
</template>
