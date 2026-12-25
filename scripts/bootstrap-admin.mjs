import { hash, Algorithm } from "@node-rs/argon2";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.local" });

const email = "pauloaraujodeveloper@gmail.com";
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
const pepper = process.env.AUTH_PEPPER;
const url = process.env.DATABASE_DIRECT_URL;
if (!url || !pepper || pepper.length < 32 || !password || password.length < 15 || password.length > 256) {
  throw new Error("Defina DATABASE_DIRECT_URL, AUTH_PEPPER e BOOTSTRAP_ADMIN_PASSWORD (15 a 256 caracteres).");
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("BEGIN");
  const existing = await client.query("SELECT id FROM users WHERE username = $1", [email]);
  if (existing.rowCount) throw new Error("A conta já existe; o bootstrap não redefine senhas.");
  const organization = await client.query("INSERT INTO organizers (name) VALUES ($1) RETURNING id", ["FCCMF / Armageddon"]);
  const passwordHash = await hash(password + pepper, { algorithm: Algorithm.Argon2id });
  await client.query("INSERT INTO users (organizer_id, username, display_name, password_hash, is_developer) VALUES ($1,$2,$3,$4,true)",
    [organization.rows[0].id, email, "Paulo Araújo", passwordHash]);
  await client.query("COMMIT");
  console.log(`Conta developer criada para ${email}.`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
