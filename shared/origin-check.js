// Suggestions only. No host is authorized at install time.
export const PRESETS = ['192.168.100.1', '192.168.18.1', '192.168.1.1', '192.168.0.1', '192.168.3.1', '10.0.0.1']
  .flatMap(ip => ['https://' + ip, 'http://' + ip]);

export function validPrivateOrigin(value) {
  if (typeof value !== 'string') return null;
  // Validate the original spelling before URL canonicalization (octal, userinfo, paths, ports).
  const match = /^(https?):\/\/((?:\d{1,3}\.){3}\d{1,3})(?::(80|443))?\/?$/.exec(value);
  if (!match || (match[3] && match[3] !== (match[1] === 'https' ? '443' : '80'))) return null;
  const parts = match[2].split('.').map(Number);
  if (parts.join('.') !== match[2] || parts.some(o => o > 255)) return null;
  const [a, b] = parts;
  if (a !== 10 && !(a === 192 && b === 168) && !(a === 172 && b >= 16 && b <= 31)) return null;
  return new URL(value).origin;
}

export function canonicalList(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(validPrivateOrigin).filter(Boolean))].slice(0, 50);
}

const access = origin => ({ origins: [origin + '/*'] });
export async function savedOrigins() {
  return canonicalList((await chrome.storage.local.get('customOrigins')).customOrigins);
}

export async function authorized(origin) {
  return validPrivateOrigin(origin) === origin && !!origin && (await savedOrigins()).includes(origin) &&
    await chrome.permissions.contains(access(origin));
}

export function locked(task) {
  return navigator.locks.request('hgconsole-origins', task);
}

// Request permission directly in the user gesture. Serialize the commit, including rollback.
export async function addOrigin(origin) {
  if (!origin || validPrivateOrigin(origin) !== origin) throw new Error('Invalid address.');
  const permission = access(origin);
  const existing = await chrome.permissions.contains(permission);
  if (!existing && !await chrome.permissions.request(permission)) throw new Error('Permission declined.');
  return locked(async () => {
    let saved;
    try {
      saved = await savedOrigins();
      if (!await chrome.permissions.contains(permission)) throw new Error('Permission revoked. Try again.');
      if (saved.includes(origin)) return;
      if (saved.length >= 50) throw new Error('Address list full. Remove a site first.');
      await chrome.storage.local.set({ customOrigins: [...saved, origin] });
    } catch (error) {
      if (!existing && !saved?.includes(origin)) await revoke(permission);
      throw error;
    }
  });
}

async function revoke(permission) {
  await chrome.permissions.remove(permission);
  if (await chrome.permissions.contains(permission)) throw new Error('Check site access in browser settings.');
}

export function removeOrigin(origin) {
  if (!origin || validPrivateOrigin(origin) !== origin) throw new Error('Invalid address.');
  return locked(async () => {
    const saved = await savedOrigins();
    await chrome.storage.local.set({ customOrigins: saved.filter(item => item !== origin) });
    await revoke(access(origin));
  });
}
