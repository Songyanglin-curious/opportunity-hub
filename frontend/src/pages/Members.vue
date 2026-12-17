<script setup lang="ts">
import { Settings2 } from '@lucide/vue'
import { useHub } from '../store'
import { roleNames, permissionNames } from '../domain'
import Avatar from '../components/Avatar.vue'

const hub = useHub()
</script>
<template>
  <section class="card">
    <div class="queue-head">
      <h2>{{ hub.s.me.areaName }}</h2>
      <small>{{ hub.s.members.length }} 位成员</small>
    </div>
    <button v-for="m in hub.s.members" :key="m.id" class="task" @click="hub.open({kind:'分配角色', id:m.id})">
      <Avatar :name="m.name"/>
      <span class="person">
        <strong>{{m.name}}{{m.primaryOwner?' · 默认收件人':''}}</strong>
        <span class="member-roles">{{m.roles.map(r=>roleNames[r]).join(' · ') || '未分配角色'}}</span>
        <small>生效权限　{{m.permissions.map(p=>permissionNames[p]).join('、')}}</small>
      </span>
      <Settings2/>
    </button>
  </section>
</template>
<style scoped>
.member-roles { color: var(--brand); font-size:13px; }
.person { overflow-wrap:anywhere; }
</style>
