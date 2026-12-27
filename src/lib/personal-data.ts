import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

function key() {
  const pepper = process.env.AUTH_PEPPER;
  if (!pepper || pepper.length < 32) throw new Error("Chave de dados pessoais não configurada.");
  return createHmac("sha256", pepper).update("fccmf:personal-data:aes-256-gcm:v1").digest();
}

export function encryptPersonalData(value: unknown) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), nonce);
  const payload = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", nonce.toString("base64url"), cipher.getAuthTag().toString("base64url"),
    payload.toString("base64url")].join(".");
}

export function decryptPersonalData<T>(encrypted: string): T {
  const [version, nonce, tag, payload, extra] = encrypted.split(".");
  if (version !== "v1" || !nonce || !tag || !payload || extra) throw new Error("Formato de dados pessoais inválido.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(nonce, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(payload, "base64url")), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8")) as T;
}
