import type { AccessCatalog } from '../src/domain'

export const catalog: AccessCatalog = {
  roles: [
    { role: 'employee', permissions: ['submit', 'assist'] },
    { role: 'analyst', permissions: ['review'] },
    { role: 'projectOwner', permissions: ['publish', 'audit'] },
    { role: 'contributionReviewer', permissions: ['confirm'] },
    { role: 'administrator', permissions: ['admin'] },
  ],
  extraPermissions: ['stats'],
}
