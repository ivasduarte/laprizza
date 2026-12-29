// LaPrizza – SYS17: valida os ficheiros escritos por SMB com as mesmas regras da API (SYS04).
// O que falha sai da partilha para a quarentena. Corre como "deploy" (laprizza-share-guard.service).
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const DAY_MS = 24 * 60 * 60 * 1000;

const log = (fields) =>
  console.log(JSON.stringify({ timestamp: new Date().toISOString(), type: 'SECURITY', ...fields }));

export async function findProblem(file, stats, rules) {
  if (!stats.isFile()) return 'Only regular files are allowed';
  const name = path.basename(file);
  try {
    // Mesma ordem da API: nome, tamanho (antes de ler o ficheiro) e conteúdo.
    rules.validateResourceName(name);
    if (stats.size > rules.MAX_FILE_SIZE_BYTES) return 'File larger than the allowed size';
    rules.validateResourceContent(name, await fs.readFile(file));
    return null;
  } catch (err) {
    if (err.code) throw err; // erro de disco: não é um problema do ficheiro
    return err.message;
  }
}

async function quarantine(file, quarantineDir) {
  const shortName = [...path.basename(file)].slice(0, 40).join('');
  const target = path.join(quarantineDir, `${randomUUID()}-${shortName}`);
  try {
    await fs.rename(file, target);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    await fs.cp(file, target, { recursive: true, verbatimSymlinks: true });
    await fs.rm(file, { recursive: true });
  }
  return path.basename(target);
}

export function createGuard({ dir, quarantineDir, rules, settleMs, retentionDays }) {
  const approved = new Map();

  async function scan(now = Date.now()) {
    const names = (await fs.readdir(dir)).filter((name) => !name.startsWith('.'));
    for (const name of approved.keys()) if (!names.includes(name)) approved.delete(name);

    for (const name of names) {
      const file = path.join(dir, name);
      try {
        const stats = await fs.lstat(file);
        const version = `${stats.ino}:${stats.size}:${stats.ctimeMs}`;
        if (approved.get(name) === version) continue;
        // Uma cópia em curso muda o ctime: só se valida depois de estabilizar.
        if (now - stats.ctimeMs < settleMs) continue;

        const reason = await findProblem(file, stats, rules);
        if (reason === null) {
          approved.set(name, version);
          continue;
        }
        const quarantinedAs = await quarantine(file, quarantineDir);
        log({ event: 'SHARED_RESOURCE_QUARANTINED', file: name, reason, quarantinedAs });
      } catch (err) {
        if (err.code === 'ENOENT') continue; // apagado ou renomeado entretanto
        log({ event: 'SHARED_RESOURCE_SCAN_ERROR', file: name, error: err.code ?? err.message });
      }
    }
  }

  // A quarentena pode ter dados pessoais: não fica guardada indefinidamente.
  async function purge(now = Date.now()) {
    for (const name of await fs.readdir(quarantineDir)) {
      const file = path.join(quarantineDir, name);
      if (now - (await fs.lstat(file)).ctimeMs < retentionDays * DAY_MS) continue;
      await fs.rm(file, { recursive: true });
      log({ event: 'SHARED_RESOURCE_QUARANTINE_PURGED', quarantinedAs: name });
    }
  }

  return { scan, purge };
}

async function main() {
  const rulesPath =
    process.env.RULES_MODULE ??
    '/opt/laprizza/current/src/domain/shared-resources/shared-resources.domain.js';
  const loadedFrom = await fs.realpath(rulesPath);
  const guard = createGuard({
    dir: process.env.SHARED_DIR ?? '/srv/laprizza-shared',
    quarantineDir: process.env.QUARANTINE_DIR ?? '/var/lib/laprizza/share-quarantine',
    rules: await import(pathToFileURL(loadedFrom)),
    settleMs: 5000,
    retentionDays: 7,
  });
  log({ event: 'SHARED_RESOURCE_GUARD_STARTED', rules: loadedFrom });

  for (;;) {
    await guard.scan();
    await guard.purge();
    await new Promise((resolve) => setTimeout(resolve, 2000));
    // Novo deploy (SYS01): termina e o systemd volta a arrancar com as regras dessa versão.
    if ((await fs.realpath(rulesPath)) !== loadedFrom) return;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(await fs.realpath(process.argv[1])).href) {
  await main();
}
