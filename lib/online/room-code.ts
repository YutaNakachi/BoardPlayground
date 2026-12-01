const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** 部屋コード入力欄用。全角英数字を半角にし、英数字のみ 6 文字まで残す。 */
export function normalizeRoomCodeInput(raw: string): string {
  const halfWidth = raw.replace(/[Ａ-Ｚａ-ｚ０-９]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0xfee0)
  );
  return halfWidth.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

/**
 * 暗号学的乱数で部屋コードを作る（推測で他人の部屋に入られにくくする）。
 * CHARSET は 32 文字なので、1 バイト % 32 で偏りは出ない。
 */
export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += CHARSET[bytes[i] % CHARSET.length];
  }
  return code;
}
