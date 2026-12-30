'use strict';
// All writes here are local to the extension and scoped by the approved origin.
let labels = {}, profiles = [];
function storageKey(name) { return 'v1:' + ROUTER_ORIGIN + ':' + name; }
function withLock(name, task) { return navigator.locks.request(storageKey(name), task); }
function devLabels() { return labels; }
function devLabel(mac) { return labels[mac] || ''; }

async function storedLabels() {
  const key = storageKey('labels');
  const saved = (await chrome.storage.local.get(key))[key] ?? {};
  if (!plainObj(saved) || Object.entries(saved).some(([k,v]) => !validMac(k) || typeof v !== 'string' || v.length > 40)) {
    throw new Error('Invalid labels');
  }
  return saved;
}
async function saveLabels(value) {
  await chrome.storage.local.set({ [storageKey('labels')]: value });
  labels = value;
}
async function storedProfiles() {
  const key = storageKey('profiles');
  const value = (await chrome.storage.local.get(key))[key];
  if (value === undefined) return [];
  const { next, report } = planImport([], value, []);
  if (next.length !== value.profiles.length || report.invalid) throw new Error('Corrupt profiles');
  return next;
}
async function importProfiles(file, state) {
  if (!file || file.size > 65536) throw new Error('Invalid file size');
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
  return withLock('profiles', async () => {
    const current = await storedProfiles();
    if (state !== S) throw new Error('View changed');
    const { next, report } = planImport(current, data, state.dhcpStatic.map(row => row.ip));
    if (report.added) await chrome.storage.local.set({ [storageKey('profiles')]: { v: 1, profiles: next } });
    profiles = next;
    return report;
  });
}
async function clearSaved() {
  await withLock('profiles', () => withLock('labels', async () => {
    await chrome.storage.local.remove([storageKey('labels'), storageKey('profiles')]);
    profiles = [];
    labels = {};
  }));
}
