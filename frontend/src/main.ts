import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import Dashboard from './pages/Dashboard.vue'
import Leads from './pages/Leads.vue'
import Projects from './pages/Projects.vue'
import Statistics from './pages/Statistics.vue'
import Members from './pages/Members.vue'
import './styles/forms.css'
import './styles/progress.css'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: Dashboard },
    { path: '/leads', name: 'leads', component: Leads },
    { path: '/projects', name: 'projects', component: Projects },
    { path: '/statistics', name: 'statistics', component: Statistics },
    { path: '/members', name: 'members', component: Members },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
createApp(App).use(createPinia()).use(router).mount('#root')
