import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

interface EncryptedVaultFile {
  version: 1;
  entries: Record<string, string>;
}

const KEY_RE = /^[a-zA-Z0-9._:@-]{1,128}$/;
const CIPHER_PREFIX = "v1:safe:";

/**
 * OS-native encrypted credential store for Mixel Studio Desktop v2 (Spec 034 · T3.2 / C-08).
 *
 * - Persists ONLY OS-encrypted ciphertext (`Electron safeStorage` backed by Windows DPAPI,
 *   macOS Keychain, or Linux Secret Service) inside `userData/credentials.enc.json`.
 * - NEVER writes plaintext credentials to disk or into any game workspace.
 * - When OS encryption is unavailable (e.g., headless CI Linux without keyring),
 *   automatically degrades to volatile process-memory-only storage.
 */
export class DesktopCredentialStore {
  private readonly vaultPath: string;
  private readonly safeStorage: SafeStorageLike | null;
  private readonly memoryOnly = new Map<string, string>();

  constructor(userDataDir: string, safeStorage: SafeStorageLike | null) {
    this.vaultPath = path.join(userDataDir, "credentials.enc.json");
    this.safeStorage = safeStorage;
  }

  isOsEncryptionAvailable(): boolean {
    try {
      return Boolean(this.safeStorage?.isEncryptionAvailable());
    } catch {
      return false;
    }
  }

  private assertKey(accountKey: string): string {
    const clean = accountKey.trim();
    if (!KEY_RE.test(clean)) {
      throw new Error("INVALID_CREDENTIAL_KEY");
    }
    return clean;
  }

  private async readVault(): Promise<EncryptedVaultFile> {
    try {
      const parsed = JSON.parse(await readFile(this.vaultPath, "utf8")) as Partial<EncryptedVaultFile>;
      if (parsed.version === 1 && parsed.entries && typeof parsed.entries === "object") {
        return { version: 1, entries: { ...parsed.entries } };
      }
    } catch {
      // Missing or unreadable vault starts empty.
    }
    return { version: 1, entries: {} };
  }

  private async writeVault(vault: EncryptedVaultFile): Promise<void> {
    await mkdir(path.dirname(this.vaultPath), { recursive: true });
    await writeFile(this.vaultPath, `${JSON.stringify(vault, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  }

  async saveSecret(accountKey: string, secret: string): Promise<{ persisted: boolean; encrypted: boolean }> {
    const key = this.assertKey(accountKey);
    const trimmed = secret.trim();
    if (!trimmed) throw new Error("EMPTY_CREDENTIAL");

    if (!this.isOsEncryptionAvailable() || !this.safeStorage) {
      // Never write plaintext to disk when OS encryption is unavailable.
      this.memoryOnly.set(key, trimmed);
      return { persisted: false, encrypted: false };
    }

    const encryptedBuf = this.safeStorage.encryptString(trimmed);
    const vault = await this.readVault();
    vault.entries[key] = `${CIPHER_PREFIX}${encryptedBuf.toString("base64")}`;
    await this.writeVault(vault);
    this.memoryOnly.delete(key);
    return { persisted: true, encrypted: true };
  }

  async loadSecret(accountKey: string): Promise<string | null> {
    const key = this.assertKey(accountKey);
    const mem = this.memoryOnly.get(key);
    if (mem !== undefined) return mem;

    if (!this.isOsEncryptionAvailable() || !this.safeStorage) {
      return null;
    }
    const vault = await this.readVault();
    const encoded = vault.entries[key];
    if (!encoded || !encoded.startsWith(CIPHER_PREFIX)) return null;
    try {
      const cipherBuf = Buffer.from(encoded.slice(CIPHER_PREFIX.length), "base64");
      return this.safeStorage.decryptString(cipherBuf);
    } catch {
      return null;
    }
  }

  async clearSecret(accountKey: string): Promise<boolean> {
    const key = this.assertKey(accountKey);
    const existedMem = this.memoryOnly.delete(key);
    const vault = await this.readVault();
    const existedDisk = Object.prototype.hasOwnProperty.call(vault.entries, key);
    if (existedDisk) {
      delete vault.entries[key];
      await this.writeVault(vault);
    }
    return existedMem || existedDisk;
  }
}
