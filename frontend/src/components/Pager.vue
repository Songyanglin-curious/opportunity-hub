<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
const { total, size } = defineProps<{ total: number; size: number }>()
const page = defineModel<number>({ required: true })
const pages = computed(() => Math.max(1, Math.ceil(total / size)))
</script>
<template>
  <div class="pager">
    <span>共 {{ total }} 条</span>
    <div>
      <button aria-label="上一页" :disabled="page <= 1" @click="page--"><ChevronLeft /></button>
      <span>{{ page }} / {{ pages }}</span>
      <button aria-label="下一页" :disabled="page >= pages" @click="page++"><ChevronRight /></button>
    </div>
  </div>
</template>
