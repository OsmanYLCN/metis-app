import { readFileSync } from 'node:fs';

const root = new URL('../apps/desktop/src-tauri/', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');

// The desktop currently has one local window. Detect missing declarations
// before packaging, without generating or granting permissions automatically.
export function checkDesktopCommands(main = read('src/main.rs'), build = read('build.rs'),
  capability = JSON.parse(read('capabilities/local-storage.json')),
  config = JSON.parse(read('tauri.conf.json'))) {
  const handlers = main.match(/generate_handler!\s*\[([^\]]+)\]/)?.[1];
  const commands = build.match(/\.commands\(\s*&\[([^\]]+)\]/)?.[1];
  if (!handlers || !commands) throw new Error('Cannot verify the Tauri command lists.');
  if (!capability.local || !capability.windows.includes('main') ||
      !config.app.security.capabilities.includes(capability.identifier)) {
    throw new Error('The local main window is missing its storage capability.');
  }
  const declared = new Set(Array.from(commands.matchAll(/"(\w+)"/g), match => match[1]));
  const allowed = new Set(capability.permissions);
  const missing = [];
  for (const name of handlers.replace(/\/\/[^\n]*/g, '').split(',').map(s => s.trim().split('::').at(-1)).filter(Boolean)) {
    if (!declared.has(name)) missing.push(name + ' in build.rs');
    const permission = 'allow-' + name.replaceAll('_', '-');
    if (!allowed.has(permission)) missing.push(permission + ' in local-storage.json');
  }
  if (missing.length) throw new Error('Review missing desktop command declarations: ' + missing.join(', '));
}
