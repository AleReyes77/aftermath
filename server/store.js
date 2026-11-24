// Almacenamiento de simulaciones en un archivo JSON local.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function createStore(file) {
  let cache = null;
  let queue = Promise.resolve();

  async function load() {
    if (cache) return cache;
    try {
      cache = JSON.parse(await fs.readFile(file, 'utf8'));
      if (!Array.isArray(cache)) cache = [];
    } catch (err) {
      if (err.code !== 'ENOENT') console.error('No se pudo leer el almacenamiento:', err.message);
      cache = [];
    }
    return cache;
  }

  // Escritura atómica y en serie para no corromper el archivo
  function persist() {
    queue = queue.then(async () => {
      await fs.mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(cache, null, 2));
      await fs.rename(tmp, file);
    });
    return queue;
  }

  return {
    async list() {
      const all = await load();
      return all
        .map(r => ({ id: r.id, title: r.structure.title, createdAt: r.createdAt, updatedAt: r.updatedAt, source: r.source }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async get(id) {
      return (await load()).find(r => r.id === id) || null;
    },
    async create(data) {
      const all = await load();
      const now = new Date().toISOString();
      const record = { id: crypto.randomBytes(6).toString('base64url'), createdAt: now, updatedAt: now, ...data };
      all.push(record);
      await persist();
      return record;
    },
    async update(id, patch) {
      const all = await load();
      const i = all.findIndex(r => r.id === id);
      if (i < 0) return null;
      all[i] = { ...all[i], ...patch, id, updatedAt: new Date().toISOString() };
      await persist();
      return all[i];
    },
    async remove(id) {
      const all = await load();
      const i = all.findIndex(r => r.id === id);
      if (i < 0) return false;
      all.splice(i, 1);
      await persist();
      return true;
    }
  };
}
