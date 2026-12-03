import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Entry } from "@napi-rs/keyring";

/** Keyring service name; the account is the API host. */
export const SERVICE = "ai.berti";

export type Where = "keyring" | "file";

export interface KeyringApi {
  set(service: string, account: string, value: string): void;
  get(service: string, account: string): string | null;
  delete(service: string, account: string): void;
}

export const systemKeyring: KeyringApi = {
  set: (service, account, value) => new Entry(service, account).setPassword(value),
  get: (service, account) => new Entry(service, account).getPassword(),
  delete: (service, account) => void new Entry(service, account).deletePassword(),
};

/** Keeps the machine key in the system keyring, or in a 0600 "credentials" file in dir when there is none. */
export class SecretStore {
  constructor(
    private readonly dir: string,
    private readonly keyring: KeyringApi = systemKeyring,
  ) {}

  private get file() {
    return join(this.dir, "credentials");
  }

  save(account: string, key: string): Where {
    try {
      this.keyring.set(SERVICE, account, key);
      if (this.keyring.get(SERVICE, account) === key) {
        rmSync(this.file, { force: true });
        return "keyring";
      }
    } catch {
      // no usable keyring: fall back to the file
    }
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, `${key}\n`, { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.file);
    return "file";
  }

  load(account: string): { key: string; where: Where } | null {
    try {
      const key = this.keyring.get(SERVICE, account);
      if (key) return { key, where: "keyring" };
    } catch {
      // look in the file
    }
    try {
      const key = readFileSync(this.file, "utf8").trim();
      return key ? { key, where: "file" } : null;
    } catch {
      return null;
    }
  }

  delete(account: string): void {
    try {
      this.keyring.delete(SERVICE, account);
    } catch {
      // nothing in the keyring
    }
    rmSync(this.file, { force: true });
  }
}
