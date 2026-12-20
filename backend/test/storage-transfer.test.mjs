import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execute = promisify(execFile);
const script = fileURLToPath(new URL("../scripts/storage-transfer.mjs", import.meta.url));

test("backup e restauração preservam caminhos em armazenamento simulado", async () => {
  const uploaded = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      if (request.url === "/storage/v1/object/list/test" && request.method === "POST") {
        const { prefix } = JSON.parse(body);
        const entries = prefix ? [{ name: "segundo.pdf", id: "2" }] : [{ name: "pasta", id: null }, { name: "primeiro.pdf", id: "1" }];
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify(entries));
      } else if (request.method === "GET") {
        response.setHeader("Content-Type", "application/pdf");
        response.end(request.url.includes("segundo.pdf") ? "segundo" : "primeiro");
      } else if (request.method === "POST" && request.url.startsWith("/storage/v1/object/test/")) {
        uploaded.push(request.url);
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify({ Key: request.url }));
      } else {
        response.writeHead(404);
        response.end();
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const temp = await mkdtemp(path.join(os.tmpdir(), "npoc-storage-test-"));
  const backupPath = path.join(temp, "backup");
  const env = {
    ...process.env,
    SUPABASE_URL: `http://127.0.0.1:${server.address().port}`,
    SUPABASE_SERVICE_ROLE_KEY: "test-key",
    SUPABASE_BUCKET: "test",
  };
  try {
    await execute(process.execPath, [script, "backup", backupPath], { env });
    assert.equal(await readFile(path.join(backupPath, "primeiro.pdf"), "utf8"), "primeiro");
    assert.equal(await readFile(path.join(backupPath, "pasta", "segundo.pdf"), "utf8"), "segundo");
    await execute(process.execPath, [script, "restore", backupPath], { env });
    assert.deepEqual(uploaded.sort(), [
      "/storage/v1/object/test/pasta/segundo.pdf",
      "/storage/v1/object/test/primeiro.pdf",
    ]);
    await assert.rejects(execute(process.execPath, [script, "backup", backupPath], { env }));
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(temp, { recursive: true, force: true });
  }
});
