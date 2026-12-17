<script setup lang="ts">
defineProps<{ items: string[] }>()
const value = defineModel<string>({ required: true })
</script>
<template>
  <div class="tabs">
    <button
      v-for="item in items"
      :key="item"
      type="button"
      :aria-pressed="value === item"
      :class="{ current: value === item }"
      @click="value = item"
    >
      {{ item }}
    </button>
  </div>
</template>
