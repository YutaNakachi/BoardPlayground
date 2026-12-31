import { normalizeRoomCodeInput } from "./room-code";

// 保存できない端末でも同一画面内では操作の秘密を保持する。
const attempts = new Map<string, string>();

export function joinAttemptKey(code: string) {
  return "bp_join_attempt_" + normalizeRoomCodeInput(code);
}

function read(key: string): string | null {
  let entry = attempts.get(key);
  try {
    entry ??= sessionStorage.getItem(key) ?? undefined;
  } catch { /* 保存拒否 */ }
  if (!entry) return null;
  const [time, secret] = entry.split(".");
  return Number(time) + 86400000 > Date.now() && /^[A-Za-z0-9_-]{43}$/.test(secret) ? secret : null;
}

export function hasPendingJoinAttempt(code: string): boolean {
  return !!read(joinAttemptKey(code));
}

export function pendingJoinHeaders(code: string): Record<string, string> {
  const secret = read(joinAttemptKey(code));
  return secret ? { "x-room-attempt": secret } : {};
}

function begin(key: string) {
  const saved = read(key);
  if (saved) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const secret = btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").slice(0, 43);
  const entry = Date.now() + "." + secret;
  attempts.set(key, entry);
  try { sessionStorage.setItem(key, entry); } catch { /* メモリのみ */ }
  return secret;
}

/** 応答本文の途中で切断されても一度だけ自動再送。席の保存前に秘密を消さない。 */
export async function postSeat<T>(
  key: string, url: string, init: RequestInit,
  onSuccess: (data: T) => void, onError: (res: Response) => Promise<Error>
): Promise<T> {
  const secret = begin(key);
  function finish() {
    if (read(key) !== secret) return;
    attempts.delete(key);
    try { sessionStorage.removeItem(key); } catch { /* 保存拒否 */ }
  }
  const headers = new Headers(init.headers);
  headers.set("x-room-attempt", secret);
  for (let i = 0; i < 2; i++) {
    let res: Response;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      res = await fetch(url, { ...init, headers, signal: controller.signal });
      if (res.ok) {
        const data = await res.json() as T;
        onSuccess(data);
        finish();
        return data;
      }
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
    if (res.status >= 500 || res.status === 408) continue;
    if (res.status !== 429) finish();
    throw await onError(res);
  }
  throw new Error("通信が途切れました。同じ画面でもう一度お試しください。");
}
