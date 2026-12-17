<script setup lang="ts">
defineProps<{ text: string }>()
const colors: Record<string, string> = {
  '待研判': 'gold',
  '核实中': 'blue',
  '待复看': 'purple',
  '已办结': 'gray',
  '待补充': 'gold',
  '待初审': 'gold',
  '待复核': 'blue',
  '未认定': 'gray',
  '未关联': 'gray',
}
</script>
<template>
  <span :class="['badge', colors[text] || 'green']">{{ text }}</span>
</template>
