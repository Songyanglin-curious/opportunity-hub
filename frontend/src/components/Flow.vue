<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check } from '@lucide/vue'
import type { Progress } from '../progress'
const { flow } = defineProps<{ flow: Progress }>()
const preview = ref(-1)
const detail = computed(() => (preview.value < flow.current ? flow.steps[preview.value] : undefined))
const canReview = (i: number) => i < flow.current && !!flow.steps[i].record
</script>
<template>
  <section class="flow" aria-label="办理流程">
    <ol>
      <li
        v-for="(step, i) in flow.steps"
        :key="i"
        :class="i < flow.current ? 'done' : i === flow.current ? 'now' : 'later'"
        :aria-current="i === flow.current ? 'step' : undefined"
      >
        <component
          :is="canReview(i) ? 'button' : 'div'"
          v-bind="
            canReview(i)
              ? {
                  type: 'button',
                  'aria-label': '回看' + step.label + ' · ' + step.person,
                  'aria-expanded': preview === i,
                }
              : {}
          "
          @click="canReview(i) && (preview = preview === i ? -1 : i)"
        >
          <span class="flow-dot">
            <Check v-if="i < flow.current || (i === flow.current && flow.ended)" aria-hidden="true" />
            <template v-else>{{ i + 1 }}</template>
          </span>
          <span class="flow-label">{{ step.label }}</span>
          <span class="flow-person">{{ step.person }}</span>
        </component>
      </li>
    </ol>
    <div v-if="detail?.record" class="flow-history">
      <strong>{{ detail.person }} · {{ detail.label }}</strong>
      <small>{{ detail.record.created.slice(0, 16) }}</small>
      <p>{{ detail.record.body }}</p>
    </div>
    <div class="flow-work">
      <div aria-live="polite">
        <strong>{{ flow.title }}</strong>
        <p>{{ flow.hint }}</p>
      </div>
      <slot />
    </div>
  </section>
</template>
