<script setup lang="ts">
import { NButton } from 'naive-ui'
import { useHub } from '../store'
defineProps<{ label: string; disabled?: boolean }>()
const hub = useHub()
</script>
<template>
  <footer>
    <slot />
    <NButton size="large" :disabled="hub.busy" @click="hub.open(null)">取消</NButton>
    <NButton
      size="large"
      attr-type="submit"
      type="primary"
      :loading="hub.busy"
      :disabled="disabled || hub.busy"
    >
      {{ label }}
    </NButton>
  </footer>
</template>
