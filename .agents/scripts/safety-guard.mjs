import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

function respond(decision, reason) {
  process.stdout.write(JSON.stringify(reason ? { decision, reason } : { decision }) + '\n');
}

// Conservative lexical checks, not a filesystem or shell sandbox.
function pathParts(raw) {
  if (typeof raw !== 'string' || !raw.trim() || /[\x00-\x1f]/.test(raw)) return null;
  const path = raw.trim().replaceAll('\\', '/').replace(/^[a-z]:/i, '').toLowerCase();
  // Windows may ignore trailing dots/spaces; preserve traversal segments.
  const clean = path.split('/').map(p => p === '.' || p === '..' ? p : p.replace(/[ .]+$/g, '')).join('/');
  const split = p => p.split('/').map(s => s.split(':')[0].replace(/[ .]+$/g, ''));
  return [split(clean), split(posix.normalize(clean))];
}

const isEnv = p => /^\.env(?:\..*)?$/.test(p) && p !== '.env.example';
const hasPair = (parts, a, b) => parts.some((p, i) => p === a && parts[i+1] === b);
function protectedPath(parts) {
  return parts.some(isEnv) || parts.includes('.git') || hasPair(parts, '.cache', 'analyses');
}
function guardPath(parts) {
  return hasPair(parts, '.agents', 'hooks.json') || parts.some((p, i) => p === '.agents' && parts[i+1] === 'scripts' && ['safety-guard.mjs', 'safety-guard.test.mjs'].includes(parts[i+2]));
}
const manifests = new Set(['package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock']);

function checkFile(name, args) {
  const paths = pathParts(args.Path ?? args.path);
  if (!paths) return respond('force_ask', 'Caminho ausente ou inválido; revisão manual necessária.');
  if (paths.some(protectedPath)) return respond('deny', 'Caminho protegido (.env, .git ou cache de análises).');
  if (name !== 'read_file') {
    if (paths.some(guardPath)) return respond('deny', 'Auto-modificação do guardrail ou dos seus testes não permitida.');
    if (paths.some(p => p.some(s => manifests.has(s)))) return respond('force_ask', 'Alteração de manifesto ou lockfile requer aprovação.');
  }
  return respond('allow');
}

// Only these exact npm commands may run automatically. They execute project
// scripts, so this assumes a trusted repository and reviewed manifests.
const npmSafe = /^npm(?:\.cmd)?\s+(?:test|run\s+(?:typecheck|build|test)|(?:--workspace|-w)\s+@lyricflow\/(?:shared|api|web)\s+run\s+(?:typecheck|build|test))$/i;
// No arbitrary git arguments, pathspecs, config overrides or branch mutation.
const gitSafe = /^git(?:\.exe)?\s+(?:status(?:\s+--short)?|diff(?:\s+--(?:stat|cached)){0,2}|log(?:\s+--oneline)?|branch(?:\s+--list)?)$/i;

function checkCommand(args) {
  const raw = args.CommandLine ?? args.commandLine;
  if (typeof raw !== 'string' || !raw.trim()) return respond('force_ask', 'Comando ausente ou inválido.');
  const cmd = raw.trim();
  // Normalize separators/quotes for conservative detection. Unknown syntax
  // never becomes automatically allowed merely because it escaped a regex.
  const scan = cmd.toLowerCase().replaceAll('\\', '/').replace(/["']/g, '');
  const words = scan.split(/[\s/=:,;|&<>()[\]{}]+/).filter(Boolean);
  if (/\bgemini_api_key\b/i.test(cmd) || /\benv:|\bprintenv\b|\bprocess\.env\b|\$env\b/i.test(cmd) || /^(?:env|set)\s*$/i.test(cmd) || words.some(w => isEnv(w.replace(/[ .]+$/g, '')))) {
    return respond('deny', 'Comando pode expor ou alterar segredos de ambiente.');
  }
  if (/(?:^|[\s/])\.git(?:[/\s]|$)|(?:^|[\s/])\.cache\/analyses(?:[/\s]|$)|\.agents\/(?:hooks\.json|scripts\/safety-guard(?:\.test)?\.mjs)/i.test(scan)) {
    // Allow the exact test runner, which only evaluates the guard with synthetic payloads.
    if (/^node(?:\.exe)?\s+--test\s+\.agents\/scripts\/safety-guard\.test\.mjs$/i.test(cmd)) return respond('force_ask', 'Execução dos testes do guardrail requer aprovação.');
    return respond('deny', 'Comando referencia arquivos ou diretórios protegidos.');
  }
  if (/\b(?:curl|wget|irm|iwr|invoke-webrequest|invoke-restmethod)(?:\.exe)?\b[^\r\n]*\|\s*(?:sh|bash|zsh|pwsh|powershell|iex|invoke-expression)\b/i.test(scan)) return respond('deny', 'Execução remota direta via pipe bloqueada.');
  if (/\bgit(?:\.exe)?\b[^\r\n]*\b(?:reset\b[^\r\n]*--hard|clean\b[^\r\n]*(?:--force|-[a-z]*f[a-z]*)|push\b[^\r\n]*(?:--force|-f\b)|branch\b[^\r\n]*(?:--(?:delete|move|copy|force)|-[dDmMcCfF]\b)|diff\b[^\r\n]*--(?:output|no-index|ext-diff))/.test(scan)) return respond('deny', 'Operação Git destrutiva ou incompatível com leitura segura.');
  if (/\b(?:remove-item|ri|del|erase|rd|rmdir|rm)(?:\.exe)?\b/i.test(scan) && /(?:^|\s)-(?:recurse|r)(?=[:\s]|$)/i.test(scan) && /(?:^|\s)-(?:force|fo|f)(?=[:\s]|$)/i.test(scan)) return respond('deny', 'Remoção recursiva forçada bloqueada.');
  if (/\brm(?:\.exe)?\s+-[a-z]*(?:r[a-z]*f|f[a-z]*r)[a-z]*(?=\s|$)/i.test(scan)) return respond('deny', 'Remoção recursiva forçada bloqueada.');
  const shellMeta = /[|;&`><\r\n$%"'(){}]/.test(cmd);
  if (!shellMeta && (npmSafe.test(cmd) || gitSafe.test(cmd))) return respond('allow');
  // All other commands, including package manager mutations, external runners,
  // unfamiliar flags, wrappers and shell composition, need explicit approval.
  return respond('force_ask', 'Comando fora da lista restrita; aprovação explícita necessária.');
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const name = String(input?.toolCall?.name ?? '').toLowerCase();
  const args = input?.toolCall?.args;
  if (!args || typeof args !== 'object') respond('force_ask', 'Payload inválido.');
  else if (['read_file', 'write_file', 'edit_file'].includes(name)) checkFile(name, args);
  else if (name === 'run_command') checkCommand(args);
  else respond('force_ask', 'Ferramenta não reconhecida pelo guardrail.');
} catch {
  respond('force_ask', 'Não foi possível validar o payload; revisão manual necessária.');
}
