import { cloneData, escapeHtml } from './storage.js';

const LEADER_PRIORITY = ['kadet', 'medyk', 'ratownik'];

function normalizeRole(role) {
  return String(role ?? '')
    .trim()
    .toLowerCase();
}

function hasRole(member, targetRole) {
  const roles = Array.isArray(member?.roles) ? member.roles : [];
  const wanted = normalizeRole(targetRole);
  return roles.some((r) => normalizeRole(r) === wanted);
}

function pickFromPoolByPriority(pool) {
  if (!Array.isArray(pool) || pool.length === 0) return null;

  for (const role of LEADER_PRIORITY) {
    const match = pool.find((member) => hasRole(member, role));
    if (match) return match.id;
  }

  return pool[0].id;
}

export function pickPatrolLeader(members, usedLeaderIds = new Set()) {
  if (!Array.isArray(members) || members.length === 0) return null;

  const unusedMembers = members.filter((m) => !usedLeaderIds.has(m.id));
  if (unusedMembers.length > 0) {
    return pickFromPoolByPriority(unusedMembers);
  }

  return pickFromPoolByPriority(members);
}

export function assignPatrolLeaders(patrols) {
  const usedLeaderIds = new Set();

  return (patrols || []).map((patrol) => {
    const members = Array.isArray(patrol?.members) ? patrol.members : [];
    const leaderId = pickPatrolLeader(members, usedLeaderIds);

    if (leaderId) {
      usedLeaderIds.add(leaderId);
    }

    return {
      ...patrol,
      leaderId,
    };
  });
}

function shuffleArray(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildPatrolsFromMembers(selectedMembers, patrolCount) {
  const count = Math.max(1, Math.floor(Number(patrolCount) || 1));
  const pool = shuffleArray(cloneData(selectedMembers || []));

  const patrols = Array.from({ length: count }, (_, idx) => ({
    id: `p_${Date.now()}_${idx}`,
    number: idx + 1,
    approved: false,
    leaderId: null,
    members: [],
  }));

  pool.forEach((member, index) => {
    patrols[index % count].members.push(member);
  });

  return assignPatrolLeaders(patrols);
}

export function findDuplicateMemberIds(patrols) {
  const counts = new Map();
  for (const patrol of patrols || []) {
    for (const member of patrol.members || []) {
      counts.set(member.id, (counts.get(member.id) || 0) + 1);
    }
  }
  return new Set(
    [...counts.entries()]
      .filter(([, count]) => count > 1)
      .map(([id]) => id)
  );
}

export function formatMemberLabel(member, leaderId, isDuplicate) {
  const fullName = `${member.firstName || ''} ${member.lastName || ''}`.trim() || 'Bez nazwy';
  const isLeader = member.id === leaderId;
  const rolesText = Array.isArray(member.roles) && member.roles.length
    ? ` (${member.roles.join(', ')})`
    : '';

  const leaderPrefix = isLeader ? '★ ' : '';
  const dupBadge = isDuplicate ? '<span class="dup-tag">duplikat</span>' : '';

  return `${leaderPrefix}${escapeHtml(fullName)}<span class="muted">${escapeHtml(rolesText)}</span>${dupBadge}`;
}
