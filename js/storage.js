import { DEFAULT_MEMBERS, ROLES, STORAGE_KEYS } from './config.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function cloneData(value) {
  return JSON.parse(JSON.stringify(value));
}

export function sortMembersByLastName(members) {
  return [...members].sort((a, b) => {
    const byLast = (a.lastName || '').localeCompare(b.lastName || '', 'pl', { sensitivity: 'base' });
    if (byLast !== 0) return byLast;
    return (a.firstName || '').localeCompare(b.firstName || '', 'pl', { sensitivity: 'base' });
  });
}

export function getTodayIsoDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function loadTheme() {
  try {
    return localStorage.getItem(STORAGE_KEYS.theme) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // ignoruj błędy pamięci
  }
}

function sanitizeMember(raw, index) {
  const roles = Array.isArray(raw?.roles)
    ? [...new Set(raw.roles.filter((r) => ROLES.includes(r)))]
    : [];
  return {
    id: String(raw?.id || `m_${Date.now()}_${index}`),
    firstName: String(raw?.firstName || '').trim(),
    lastName: String(raw?.lastName || '').trim(),
    roles,
    selected: Boolean(raw?.selected),
  };
}

export function loadMembersFromStorage() {
  try {
    const initialized = localStorage.getItem(STORAGE_KEYS.initialized);
    const rawMembers = localStorage.getItem(STORAGE_KEYS.members);

    if (!initialized || rawMembers === null) {
      const seeded = sortMembersByLastName(cloneData(DEFAULT_MEMBERS));
      persistMembersToStorage(seeded);
      return seeded;
    }

    const parsed = JSON.parse(rawMembers);
    if (!Array.isArray(parsed)) return [];
    return sortMembersByLastName(parsed.map(sanitizeMember));
  } catch {
    return sortMembersByLastName(cloneData(DEFAULT_MEMBERS));
  }
}

export function persistMembersToStorage(members) {
  const sorted = sortMembersByLastName(members);
  localStorage.setItem(STORAGE_KEYS.initialized, '1');
  localStorage.setItem(STORAGE_KEYS.members, JSON.stringify(sorted));
  return sorted;
}

export function loadEventsFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.events);
    const parsed = JSON.parse(raw || '[]');
    if (!Array.isArray(parsed)) return [];
    return sortEventsNewestFirst(parsed);
  } catch {
    return [];
  }
}

export function persistEventsToStorage(events) {
  const sorted = sortEventsNewestFirst(events);
  localStorage.setItem(STORAGE_KEYS.events, JSON.stringify(sorted));
  return sorted;
}

export function sortEventsNewestFirst(events) {
  return [...events].sort((a, b) => {
    const dateDiff = String(b.date || '').localeCompare(String(a.date || ''));
    if (dateDiff !== 0) return dateDiff;
    return Number(b.createdAt || 0) - Number(a.createdAt || 0);
  });
}

export function buildExportPayload(members, events) {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    members: sortMembersByLastName(members),
    events: sortEventsNewestFirst(events),
  };
}

export function parseImportedPayload(jsonText) {
  const data = JSON.parse(jsonText);
  if (Array.isArray(data)) {
    return {
      members: sortMembersByLastName(data.map(sanitizeMember)),
      events: null,
    };
  }
  if (data && Array.isArray(data.members)) {
    return {
      members: sortMembersByLastName(data.members.map(sanitizeMember)),
      events: Array.isArray(data.events) ? sortEventsNewestFirst(data.events) : null,
    };
  }
  throw new Error('Nieprawidłowy format pliku JSON.');
}

export function setupPwaIcons() {
  const iconUrl = './logo.png';

  const manifest = {
    name: 'Patrole i Zabezpieczenia',
    short_name: 'Patrole',
    start_url: './',
    display: 'standalone',
    background_color: '#0f172a',
    theme_color: '#dc2626',
    icons: [
      {
        src: iconUrl,
        sizes: '447x447',
        type: 'image/png',
        purpose: 'any',
      },
    ],
  };

  const manifestLink = document.getElementById('manifest-link');
  if (manifestLink) {
    manifestLink.href = `data:application/manifest+json;charset=utf-8,${encodeURIComponent(JSON.stringify(manifest))}`;
  }

  const faviconLink = document.getElementById('favicon-link');
  if (faviconLink) {
    faviconLink.type = 'image/png';
    faviconLink.href = iconUrl;
  }

  const appleIcon = document.getElementById('apple-touch-icon-link');
  if (appleIcon) {
    appleIcon.href = iconUrl;
  }
}
