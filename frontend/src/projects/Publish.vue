<script setup lang="ts">
import { reactive } from 'vue'
import { useHub } from '../store'
import FormFooter from '../components/FormFooter.vue'
const hub = useHub()
const project = reactive({ code: '', name: '', customer: '', summary: '', launched: hub.s.today })
</script>
<template>
  <form @submit.prevent="hub.send({ type: 'publish', ...project }, '项目已公示')">
    <div class="note">公示范围为{{ hub.s.me.areaName }}。仅填写已在外部立项的项目及可公开信息。</div>
    <label>
      项目编号 *
      <input v-model="project.code" name="code" maxlength="50" required />
    </label>
    <label>
      项目名称 *
      <input v-model="project.name" name="name" maxlength="120" required />
    </label>
    <label>
      相关客户 *
      <input v-model="project.customer" name="customer" maxlength="120" required />
    </label>
    <label>
      立项日期 *
      <input v-model="project.launched" type="date" name="launched" :max="hub.s.today" required />
    </label>
    <label>
      项目摘要 *
      <textarea v-model="project.summary" name="summary" maxlength="3000" rows="4" required />
    </label>
    <FormFooter label="发布公示" />
  </form>
</template>
