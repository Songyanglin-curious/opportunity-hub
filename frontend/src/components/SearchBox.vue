<script setup lang="ts">
import { Search } from '@lucide/vue'
defineProps<{ placeholder: string }>()
const value = defineModel<string>({ required: true })
</script>
<template>
  <div class="search">
    <Search />
    <input v-model="value" type="search" :aria-label="placeholder" :placeholder="placeholder" />
  </div>
</template>
