import fs from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "./config.js";

export interface StoredFile {
  key: string;
  buffer: Buffer;
  mimeType: string;
  size: number;
  originalName: string;
}

export interface CertificateStorage {
  upload(file: StoredFile): Promise<string>;
  download(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  restore(key: string, buffer: Buffer): Promise<void>;
}

class LocalStorage implements CertificateStorage {
  async upload(file: StoredFile) {
    await fs.mkdir(config.localUploadDir, { recursive: true });
    const name = `${Date.now()}-${crypto.randomUUID()}-${path.basename(file.originalName)}`;
    await fs.writeFile(path.join(config.localUploadDir, name), file.buffer);
    return name;
  }

  async download(key: string) {
    return fs.readFile(path.join(config.localUploadDir, path.basename(key)));
  }

  async remove(key: string) {
    await fs.unlink(path.join(config.localUploadDir, path.basename(key)));
  }

  async restore(key: string, buffer: Buffer) {
    const file = path.join(config.localUploadDir, path.basename(key));
    try { await fs.writeFile(file, buffer, { flag: "wx" }); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST" || !(await fs.readFile(file)).equals(buffer)) throw error;
    }
  }
}

class SupabaseStorage implements CertificateStorage {
  private client: SupabaseClient;

  constructor() {
    this.client = createClient(config.supabaseUrl!, config.supabaseKey!);
  }

  async upload(file: StoredFile) {
    const key = `${crypto.randomUUID()}.pdf`;
    const { error } = await this.client.storage.from(config.supabaseBucket).upload(key, file.buffer, {
      contentType: "application/pdf",
      upsert: false,
    });
    if (error) throw new Error(error.message);
    return key;
  }

  async download(key: string) {
    const { data, error } = await this.client.storage.from(config.supabaseBucket).download(key);
    if (error) throw new Error(error.message);
    return Buffer.from(await data.arrayBuffer());
  }

  async remove(key: string) {
    const { error } = await this.client.storage.from(config.supabaseBucket).remove([key]);
    if (error) throw new Error(error.message);
  }

  async restore(key: string, buffer: Buffer) {
    const { error } = await this.client.storage.from(config.supabaseBucket).upload(key, buffer, {
      contentType: "application/pdf", upsert: false,
    });
    if (error) {
      const { data, error: downloadError } = await this.client.storage.from(config.supabaseBucket).download(key);
      if (downloadError || !Buffer.from(await data.arrayBuffer()).equals(buffer)) throw error;
    }
  }
}

export const certificateStorage: CertificateStorage =
  config.supabaseUrl && config.supabaseKey ? new SupabaseStorage() : new LocalStorage();
