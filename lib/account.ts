export const ACCOUNT_DOMAIN = 'accounts.hoadonbanle.app';

export function normalizeLoginId(value:string) { return value.trim().toLowerCase(); }
export function validLoginId(value:string) { return /^[a-z0-9._-]{4,32}$/.test(normalizeLoginId(value)); }
export function validPassword(value:string) { return value.length >= 10 && value.length <= 128; }
export function accountEmail(loginId:string) { return `${normalizeLoginId(loginId)}@${ACCOUNT_DOMAIN}`; }
export function validRecordId(value:string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
