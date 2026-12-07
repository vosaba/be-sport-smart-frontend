// Who an account is, from its roles (01-base B2, B3b item 6). Parents have the User role and use athlete commands;
// Admin-only accounts are staff and land on the admin pages; signed-out visitors are guests.

export type AccountKind = 'guest' | 'parent' | 'staff';

export const PARENT_ROLE = 'User';
export const ADMIN_ROLE = 'Admin';

/**
 * parent: has the User role (an Admin who is also a User is a parent with an Admin menu, G1-C3).
 * staff: signed in without the User role. Accounts with the Admin role land on /sport-score-data; an account with
 * neither role (none exist in the 2026-12-04 data) is treated as a guest, so it keeps today's pages.
 */
export function accountKind(isSignedIn: boolean, roles: readonly string[] | undefined): AccountKind {
  if (!isSignedIn) return 'guest';
  if (roles?.includes(PARENT_ROLE)) return 'parent';
  if (roles?.includes(ADMIN_ROLE)) return 'staff';
  return 'guest';
}
