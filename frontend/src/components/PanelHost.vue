<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Check, X } from '@lucide/vue'
import { useHub } from '../store'
import { duty, roleSummary, type Panel } from '../workflow'
import Avatar from './Avatar.vue'
import Guide from './Guide.vue'
import Updates from './Updates.vue'
import LeadForm from '../leads/LeadForm.vue'
import LeadDetail from '../leads/LeadDetail.vue'
import ProcessForm from '../leads/ProcessForm.vue'
import RequestDetail from '../leads/RequestDetail.vue'
import Publish from '../projects/Publish.vue'
import Apply from '../projects/Apply.vue'
import ProjectDetail from '../projects/ProjectDetail.vue'
import Judge from '../projects/Judge.vue'
import EditRoles from './EditRoles.vue'

const props = defineProps<{ panel: Panel }>()
const itemId = computed(() => ('id' in props.panel ? props.panel.id : undefined))
const hub = useHub()
const router = useRouter()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
async function switchUser(id: number) {
  if (await hub.switchUser(id)) await router.replace('/')
}
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="sheet-title"
    @cancel.prevent="hub.open(null)"
    @click.self="hub.open(null)"
  >
    <div class="sheet">
      <header>
        <h2 id="sheet-title">{{ panel.kind }}</h2>
        <button type="button" class="icon" aria-label="关闭" :disabled="hub.busy" @click="hub.open(null)">
          <X />
        </button>
      </header>
      <div class="sheet-body">
        <LeadForm v-if="panel.kind === '登记线索'" />
        <LeadForm v-else-if="panel.kind === '补充说明'" :lead="hub.s.leads.find((l) => l.id === itemId)!" />
        <LeadDetail v-else-if="panel.kind === '线索详情'" :lead="hub.s.leads.find((l) => l.id === itemId)!" />
        <ProcessForm v-else-if="panel.kind === '联合研判'" :leads="panel.leads" :op="panel.op" />
        <RequestDetail v-else-if="panel.kind === '协作详情'" :id="panel.id" />
        <Updates v-else-if="panel.kind === '消息与反馈'" full />
        <Publish v-else-if="panel.kind === '发布公示'" />
        <ProjectDetail v-else-if="panel.kind === '公示详情'" :id="panel.id" />
        <Apply v-else-if="panel.kind === '关联申请'" :id="panel.id" />
        <Judge v-else-if="panel.kind === '审核详情'" :claim="hub.s.claims.find((c) => c.id === itemId)!" />
        <EditRoles
          v-else-if="panel.kind === '分配角色'"
          :actor="hub.s.members.find((m) => m.id === itemId)!"
        />
        <Guide v-else-if="panel.kind === '使用指南'" />
        <template v-else-if="panel.kind === '切换身份'">
          <div class="note">演示数据会保存在本机，请使用虚构资料。</div>
          <section v-for="area in new Set(hub.people.map((p) => p.areaName))" :key="area">
            <h3>{{ area }}</h3>
            <button
              v-for="m in hub.people.filter((m) => m.areaName === area)"
              :key="m.id"
              class="selection"
              :aria-current="hub.s.me.id === m.id ? 'true' : undefined"
              :disabled="hub.busy"
              @click="switchUser(m.id)"
            >
              <Avatar :name="m.name" />
              <span class="person">
                <span class="person-heading">
                  <strong>{{ m.name }}</strong>
                  <small>{{ roleSummary(m) }}</small>
                </span>
                <small>{{ duty(m) }}</small>
              </span>
              <Check v-if="hub.s.me.id === m.id" />
            </button>
          </section>
        </template>
      </div>
      <div v-if="hub.error" class="error" role="alert">{{ hub.error }}</div>
    </div>
  </dialog>
</template>
