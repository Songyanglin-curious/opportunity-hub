<script setup lang="ts">
defineProps<{ items: { id: number; title: string; body: string; created: string }[] }>()
</script>
<template>
  <div class="history">
    <div v-for="item in items" :key="item.id">
      <div class="between">
        <strong>{{ item.title }}</strong>
        <small>{{ item.created.slice(0, 16) }}</small>
      </div>
      <p>{{ item.body }}</p>
    </div>
  </div>
</template>
