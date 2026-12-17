<script setup lang="ts">
import { computed } from 'vue'
const { name } = defineProps<{ name: string }>()
const hue = computed(() => [160, 218, 32, 265, 200, 142][name.charCodeAt(0) % 6])
</script>
<template>
  <span class="avatar" :style="{ background: 'hsl(' + hue + ' 42% 91%)', color: 'hsl(' + hue + ' 43% 29%)' }">
    {{ name[0] }}
  </span>
</template>
