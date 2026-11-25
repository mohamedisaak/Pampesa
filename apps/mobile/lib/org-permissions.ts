export type OrgPermissions = string[];

export function isAttendantOnlyUser(permissions: OrgPermissions): boolean {
  return (
    permissions.includes("shifts.start") &&
    !permissions.includes("shifts.approve") &&
    !permissions.includes("organisation.manage")
  );
}

export function hasManagerWebAccess(permissions: OrgPermissions): boolean {
  if (isAttendantOnlyUser(permissions)) return false;
  return (
    permissions.includes("shifts.approve") ||
    permissions.includes("organisation.manage") ||
    permissions.length > 0
  );
}