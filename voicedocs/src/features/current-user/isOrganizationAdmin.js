export function isOrganizationAdmin(user) {
  return Boolean(user?.account_id && user?.account?.id === user.account_id && user?.account?.is_active && !user?.account?.is_deleted &&
    user?.role?.is_system_role === true && user?.role?.name?.trim().toLowerCase() === 'admin')
}
