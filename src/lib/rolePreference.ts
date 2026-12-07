import type { AnalysisMode, Language, UserRolePreference } from '../types/tawar';

const ROLE_STORAGE_PREFIX = 'tawarlab_user_role_v1_';
const GUEST_ROLE_KEY = 'tawarlab_user_role_v1_guest';

export function isValidUserRole(val: unknown): val is UserRolePreference {
  return val === 'buyer' || val === 'seller' || val === 'both';
}

export function loadUserRolePreference(uid: string): UserRolePreference | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${ROLE_STORAGE_PREFIX}${uid}`);
    return isValidUserRole(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveUserRolePreference(uid: string, role: UserRolePreference): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${ROLE_STORAGE_PREFIX}${uid}`, role);
  } catch {
    // ignore storage errors
  }
}

export function loadGuestRolePreference(): UserRolePreference {
  if (typeof window === 'undefined') return 'both';
  try {
    const raw = window.localStorage.getItem(GUEST_ROLE_KEY);
    return isValidUserRole(raw) ? raw : 'both';
  } catch {
    return 'both';
  }
}

export function saveGuestRolePreference(role: UserRolePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_ROLE_KEY, role);
  } catch {
    // ignore storage errors
  }
}

export function roleToDefaultAnalysisMode(
  role: UserRolePreference | null | undefined
): AnalysisMode {
  if (role === 'seller') return 'seller';
  return 'buyer';
}

export function roleShortLabel(
  role: UserRolePreference | null | undefined,
  lang: Language = 'id'
): string {
  if (lang === 'en') {
    if (role === 'seller') return 'Seller';
    if (role === 'both') return 'Both';
    return 'Buyer';
  }
  if (role === 'seller') return 'Penjual';
  if (role === 'both') return 'Dua-duanya';
  return 'Pembeli';
}

export function roleFullLabel(
  role: UserRolePreference | null | undefined,
  lang: Language = 'id'
): string {
  if (lang === 'en') {
    if (role === 'seller') return 'I want to sell';
    if (role === 'both') return 'Both';
    return 'I want to buy';
  }
  if (role === 'seller') return 'Saya mau jual';
  if (role === 'both') return 'Dua-duanya';
  return 'Saya mau beli';
}
