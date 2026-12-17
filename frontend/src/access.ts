import type { AccessCatalog, Actor, Command, Permission, Role } from './domain'

type Assignment = Extract<Command, { type: 'roles' }>

export function includedPermissions(catalog: AccessCatalog, roles: Role[]) {
  return catalog.roles.filter((definition) => roles.includes(definition.role)).flatMap((r) => r.permissions)
}

export function accessDraft(actor: Actor, catalog: AccessCatalog) {
  return {
    roles: [...actor.roles],
    excluded: includedPermissions(catalog, actor.roles).filter((p) => !actor.permissions.includes(p)),
    extra: catalog.extraPermissions.filter((p) => actor.permissions.includes(p)),
  }
}

export function assignment(member: number, draft: ReturnType<typeof accessDraft>, catalog: AccessCatalog): Assignment {
  const defaults = includedPermissions(catalog, draft.roles)
  return {
    type: 'roles',
    member,
    roles: [...draft.roles],
    excludedPermissions: draft.excluded.filter((p) => defaults.includes(p)),
    extraPermissions: [...draft.extra],
  }
}

export function effectivePermissions(cmd: Assignment, catalog: AccessCatalog): Permission[] {
  const defaults = includedPermissions(catalog, cmd.roles)
  return [...defaults.filter((p) => !cmd.excludedPermissions?.includes(p)), ...(cmd.extraPermissions ?? [])]
}
