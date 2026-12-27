import { test } from "node:test";
import assert from "node:assert/strict";
import { encryptPersonalData, decryptPersonalData } from "../src/lib/personal-data.ts";

test("endereço com acentos é cifrado e recuperado", () => {
  const oldPepper = process.env.AUTH_PEPPER;
  process.env.AUTH_PEPPER = "chave-ficticia-para-ensaio-local-com-mais-de-32-caracteres";
  try {
    const address = { street: "Rua da Constituição", number: "12", city: "Fortaleza" };
    const ciphertext = encryptPersonalData(address);
    assert.match(ciphertext, /^v1\./);
    assert.ok(!ciphertext.includes(address.street));
    assert.deepEqual(decryptPersonalData(ciphertext), address);
    const parts = ciphertext.split(".");
    const tag = parts[2];
    parts[2] = `${tag[0] === "A" ? "B" : "A"}${tag.slice(1)}`;
    assert.throws(() => decryptPersonalData(parts.join(".")));
  } finally {
    if (oldPepper === undefined) delete process.env.AUTH_PEPPER;
    else process.env.AUTH_PEPPER = oldPepper;
  }
});
