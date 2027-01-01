const { spawn, spawnSync } = require('node:child_process');
const { createReadStream, existsSync } = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');

const folder = path.resolve(__dirname, '../../.local-ai');
const server = path.join(folder, 'runtime', 'llama-server.exe');
const model = path.join(folder, 'Qwen3-1.7B-Q8_0.gguf');
const checksum = '061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a';

async function start() {
  if (!existsSync(server) || !existsSync(model)) {
    throw new Error('Install the local runtime and Qwen model first. See README.md.');
  }
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(model)) hash.update(bytes);
  if (hash.digest('hex') !== checksum) throw new Error('Model download incomplete or incorrect. Check the SHA-256 hash.');

  const devices = spawnSync(server, ['--list-devices'], { encoding: 'utf8', windowsHide: true });
  const gpu = (devices.stdout + devices.stderr).match(/(Vulkan\d+): NVIDIA/i);
  const device = process.env.LLM_DEVICE || gpu?.[1] || 'none';
  console.log('Starting local Qwen on 127.0.0.1:18080 using ' + (device === 'none' ? 'CPU' : device));
  const child = spawn(server, [
    '--model', model, '--alias', 'qwen3-1.7b', '--host', '127.0.0.1', '--port', '18080',
    '--offline', '--no-webui', '--no-agent', '--cors-origins', 'http://127.0.0.1:18080',
    '--no-cors-credentials', '--jinja', '--reasoning', 'off',
    '--parallel', '1', '--ctx-size', '4096', '--device', device,
    '--gpu-layers', device === 'none' ? '0' : 'all',
  ], { stdio: 'inherit', windowsHide: true });
  child.on('error', error => { console.error(error.message); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
}

start().catch(error => { console.error(error.message); process.exitCode = 1; });
