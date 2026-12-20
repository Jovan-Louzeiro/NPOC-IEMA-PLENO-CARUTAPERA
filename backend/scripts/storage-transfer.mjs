import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });
const [action, target] = process.argv.slice(2);
const url = process.env.SUPABASE_URL;
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
const bucket = process.env.SUPABASE_BUCKET || "certificados";
if (!["backup", "restore"].includes(action) || !target || !url || !secret) {
  console.error("Uso: npm run storage:transfer -- backup|restore CAMINHO; configure as variáveis do Supabase.");
  process.exit(1);
}

const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const storage = client.storage.from(bucket);
const root = path.resolve(target);
let count = 0;

function safeName(name) {
  if (!name || name === "." || name === ".." || name.includes("/") || name.includes("\\")) {
    throw new Error("O armazenamento contém um nome incompatível com o backup local.");
  }
}

async function backup(prefix, directory) {
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await storage.list(prefix, { limit, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw error;
    for (const entry of data) {
      safeName(entry.name);
      const key = prefix ? `${prefix}/${entry.name}` : entry.name;
      const local = path.join(directory, entry.name);
      if (entry.id === null) {
        await mkdir(local);
        await backup(key, local);
      } else {
        const { data: file, error: downloadError } = await storage.download(key);
        if (downloadError) throw downloadError;
        await writeFile(local, Buffer.from(await file.arrayBuffer()), { flag: "wx" });
        count++;
      }
    }
    if (data.length < limit) break;
  }
}

async function restore(prefix, directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    safeName(entry.name);
    const key = prefix ? `${prefix}/${entry.name}` : entry.name;
    const local = path.join(directory, entry.name);
    if (entry.isDirectory()) await restore(key, local);
    else if (entry.isFile()) {
      const buffer = await readFile(local);
      const { error } = await storage.upload(key, buffer, { contentType: "application/pdf", upsert: false });
      if (error) throw error;
      count++;
    } else throw new Error("Links simbólicos e arquivos especiais não são aceitos.");
  }
}

try {
  if (action === "backup") {
    await mkdir(root);
    await backup("", root);
  } else {
    await restore("", root);
  }
  console.log(`${action === "backup" ? "Backup" : "Restauração"} concluído: ${count} arquivo(s).`);
} catch (error) {
  console.error("Transferência interrompida. Verifique o caminho, as permissões e possíveis arquivos parciais.");
  console.error(error instanceof Error ? error.message : "Erro desconhecido.");
  process.exitCode = 1;
}
