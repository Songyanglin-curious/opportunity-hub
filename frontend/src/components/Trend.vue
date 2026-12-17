<script setup lang="ts">
import { ref, computed } from 'vue'
import { dayAfter } from '../domain'
import { useHub } from '../store'
const { long } = defineProps<{ long?: boolean }>()
const hub = useHub()
const period = ref(long ? 14 : 7)
const hover = ref(-1)
const chart = computed(() => {
  const span = period.value
  const s = hub.s
  const data = Array.from({ length: span }, (_, i) => {
    const day = dayAfter(s.today, i - span + 1)
    const count =
      s.stats?.days.find((d) => d.date === day)?.total ??
      s.leads.filter((l) => l.created.startsWith(day)).length
    return { day, count }
  })
  const max = Math.max(3, ...data.map((d) => d.count))
  const total = data.reduce((sum, p) => sum + p.count, 0)
  const width = long ? 670 : 300
  const step = (width - 30) / (span - 1)
  const x = (i: number) => 15 + i * step
  const y = (count: number) => 110 - (95 * count) / max
  const line = data
    .map((p, i) =>
      i
        ? `C ${x(i) - step / 2} ${y(data[i - 1].count)}, ${x(i) - step / 2} ${y(p.count)}, ${x(i)} ${y(p.count)}`
        : `M ${x(i)} ${y(p.count)}`
    )
    .join(' ')
  return { data, width, total, step, x, y, line }
})
</script>
<template>
  <section class="card trend">
    <div class="between">
      <h2>{{ hub.s.stats ? '新增线索' : '我的登记趋势' }}</h2>
      <select v-model.number="period" aria-label="趋势周期" @change="hover = -1">
        <option v-for="days in [7, 14, 30]" :key="days" :value="days">近 {{ days }} 天</option>
      </select>
    </div>
    <div class="chart-total">
      <strong>{{ chart.total }}</strong>
      条
      <small>
        {{
          chart.data[hover]
            ? chart.data[hover].day.slice(5) + ' 新增 ' + chart.data[hover].count + ' 条'
            : hub.s.stats
              ? hub.s.me.areaName
              : '本人提交'
        }}
      </small>
    </div>
    <svg
      class="graph"
      :viewBox="'0 0 ' + chart.width + ' 138'"
      role="img"
      :aria-label="chart.data.map((p) => p.day + ' 新增 ' + p.count + ' 条').join('，')"
      @mouseleave="hover = -1"
    >
      <defs>
        <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
          <stop stop-color="#39b78a" stop-opacity=".27" />
          <stop offset="1" stop-color="#39b78a" stop-opacity=".02" />
        </linearGradient>
      </defs>
      <path
        v-for="n in [15, 47, 79, 110]"
        :key="n"
        stroke="#e3ebe8"
        stroke-dasharray="3 3"
        :d="'M 15 ' + n + ' H ' + (chart.width - 15)"
      />
      <path :d="chart.line + ' L ' + (chart.width - 15) + ' 110 H 15 Z'" fill="url(#fade)" />
      <path :d="chart.line" stroke="#118261" stroke-width="2.3" fill="none" />
      <g v-for="(p, i) in chart.data" :key="p.day" @mouseenter="hover = i">
        <text
          v-if="period === 7 || (long && period === 14) || hover === i"
          :x="chart.x(i)"
          :y="chart.y(p.count) - 8"
          text-anchor="middle"
          font-size="10"
          fill="#14735d"
        >
          {{ p.count }}
        </text>
        <circle
          :cx="chart.x(i)"
          :cy="chart.y(p.count)"
          :r="i === hover ? 4.5 : 2.8"
          stroke="#118261"
          stroke-width="1.7"
          :fill="i === hover ? '#118261' : 'white'"
        />
        <text
          v-if="i % Math.ceil(period / (long ? 14 : 7)) === 0"
          :x="chart.x(i)"
          y="132"
          font-size="10"
          text-anchor="middle"
          fill="#788783"
        >
          {{ p.day.slice(5).replace('-', '/') }}
        </text>
        <rect :x="chart.x(i) - chart.step / 2" y="0" :width="chart.step" height="119" fill="transparent">
          <title>{{ p.day }} · {{ p.count }} 条</title>
        </rect>
      </g>
    </svg>
  </section>
</template>
