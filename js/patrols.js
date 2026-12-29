const LEADER_ROLE_PRIORITY = ['kadet', 'medyk', 'ratownik'];

function normalizeRole(role) {
  return String(role ?? '').trim().toLowerCase();
}

function hasRole(member, roleName) {
  const roles = Array.isArray(member?.roles) ? member.roles : [];
  const target = normalizeRole(roleName);
  return roles.some((r) => normalizeRole(r) === target);
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickMemberByRolePriority(members, memberMap) {
  for (const role of LEADER_ROLE_PRIORITY) {
    const matchId = members.find((id) => hasRole(memberMap.get(id), role));
    if (matchId) return matchId;
  }
  return null;
}

/**
 * Dobieranie lidera dla pojedynczego patrolu (zachowane dla kompatybilności z ui.js).
 * Jeśli podasz `usedLeaderIds`, najpierw szuka osoby jeszcze nieużytej jako lider.
 */
export function resolveLeaderId(memberIds, memberMap, usedLeaderIds = new Set()) {
  const ids = Array.isArray(memberIds) ? memberIds : [];
  if (ids.length === 0) return null;

  const unusedIds = ids.filter((id) => !usedLeaderIds.has(id));

  if (unusedIds.length > 0) {
    const byPriorityUnused = pickMemberByRolePriority(unusedIds, memberMap);
    if (byPriorityUnused) return byPriorityUnused;
    return unusedIds[0];
  }

  const byPriorityAny = pickMemberByRolePriority(ids, memberMap);
  if (byPriorityAny) return byPriorityAny;

  return ids[0];
}

export function generatePatrols(selectedMembers, patrolCount) {
  const count = Math.max(1, Math.floor(Number(patrolCount) || 1));
  const pool = shuffleArray(selectedMembers || []);

  const patrols = Array.from({ length: count }, (_, idx) => ({
    index: idx + 1,
    approved: false,
    memberIds: [],
    leaderId: null,
  }));

  pool.forEach((member, idx) => {
    patrols[idx % count].memberIds.push(member.id);
  });

  const memberMap = new Map(pool.map((m) => [m.id, m]));
  const usedLeaderIds = new Set();

  for (const patrol of patrols) {
    const leaderId = resolveLeaderId(patrol.memberIds, memberMap, usedLeaderIds);
    patrol.leaderId = leaderId;
    if (leaderId) usedLeaderIds.add(leaderId);
  }

  return patrols;
}

export function analyzePatrolDuplicates(patrols) {
  const counts = new Map();
  const patrolMapByMember = new Map();

  for (const patrol of patrols || []) {
    for (const id of patrol.memberIds || []) {
      counts.set(id, (counts.get(id) || 0) + 1);
      const list = patrolMapByMember.get(id) || [];
      if (!list.includes(patrol.index)) list.push(patrol.index);
      patrolMapByMember.set(id, list);
    }
  }

  const duplicates = new Set(
    [...counts.entries()]
      .filter(([, c]) => c > 1)
      .map(([id]) => id)
  );

  return { duplicates, patrolMapByMember };
}
