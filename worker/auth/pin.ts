export type PinState = { hash: string; version: number };

export async function hashPin(pin: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pin));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function getPinState(db: D1Database): Promise<PinState> {
  const hashRow = await db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .bind("pin_hash")
    .first<{ value: string }>();
  const versionRow = await db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .bind("pin_version")
    .first<{ value: string }>();

  if (!hashRow || !versionRow) {
    throw new Error("PIN settings are missing from app_settings");
  }
  return { hash: String(hashRow.value), version: Number(versionRow.value) };
}

export async function setPin(db: D1Database, hash: string, version: number): Promise<void> {
  await db.batch([
    db.prepare("UPDATE app_settings SET value = ? WHERE key = ?").bind(hash, "pin_hash"),
    db
      .prepare("UPDATE app_settings SET value = ? WHERE key = ?")
      .bind(String(version), "pin_version"),
  ]);
}
