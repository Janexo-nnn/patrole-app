import { cloneData, escapeHtml } from './storage.js';

function hasRole(member, roleName) {
  const roles = Array.isArray(member?.roles) ? member.roles : [];
  const target = String(roleName).toLowerCase();
  return roles.some((r) => String(r).toLowerCase() === target);
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickPatrolLeader(members, usedLeaderIds = new Set()) {
  if (!Array.isArray(members) || members.length === 0) return null;

  const unused = members.filter((m) => !usedLeaderIds.has(m.id));

  const unusedCadet = unused.find((m) => hasRole(m, 'kadet'));
  if (unusedCadet) return unusedCadet.id;

  const unusedRescuer = unused.find((m) => hasRole(m, 'ratownik'));
  if (unusedRescuer) return unusedRescuer.id;

  if (unused.length > 0) return unused[0].id;

  const anyCadet = members.find((m) => hasRole(m, 'kadet'));
  if (anyCadet) return anyCadet.id;

  const anyRescuer = members.find((m) => hasRole(m, 'ratownik'));
  if (anyRescuer) return anyRescuer.id;

  return members[0].id;
}

export function assignPatrolLeaders(patrols) {
  const usedLeaderIds = new Set();

  return patrols.map((patrol) => {
    const members = Array.isArray(patrol.members) ? patrol.members : [];
    const currentLeaderValid =
      patrol.leaderId &&
      members.some((m) => m.id === patrol.leaderId) &&
      !usedLeaderIds.has(patrol.leaderId);

    const leaderId = currentLeaderValid
      ? patrol.leaderId
      : pickPatrolLeader(members, usedLeaderIds);

    if (leaderId) usedLeaderIds.add(leaderId);

    return {
      ...patrol,
      leaderId,
    };
  });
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
