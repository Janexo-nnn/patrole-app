const LEADER_ROLE_PRIORITY = ['kadet', 'medyk', 'ratownik'];

function normalizeRole(role) {
  return String(role ?? '').trim().toLowerCase();
}

function getMemberRoles(member) {
  if (Array.isArray(member?.roles)) return member.roles.map(normalizeRole);
  if (typeof member?.role === 'string') return [normalizeRole(member.role)];
  return [];
}

function hasRole(member, roleName) {
  const target = normalizeRole(roleName);
  return getMemberRoles(member).includes(target);
}

function getLeaderRank(member) {
  const roles = getMemberRoles(member);
  for (let i = 0; i < LEADER_ROLE_PRIORITY.length; i += 1) {
    if (roles.includes(LEADER_ROLE_PRIORITY[i])) return i;
  }
  return LEADER_ROLE_PRIORITY.length;
}

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickMemberByRolePriority(memberIds, memberMap) {
  for (const role of LEADER_ROLE_PRIORITY) {
    const matchId = memberIds.find((id) => hasRole(memberMap.get(id), role));
    if (matchId) return matchId;
  }
  return null;
}

export function resolveLeaderId(memberIds, memberMap, usedLeaderIds = new Set()) {
  const ids = Array.isArray(memberIds) ? memberIds : [];
  if (ids.length === 0) return null;

  const unusedIds = ids.filter((id) => !usedLeaderIds.has(id));
  const poolIds = unusedIds.length > 0 ? unusedIds : ids;

  const ranked = [...poolIds].sort((a, b) => {
    const rankDiff = getLeaderRank(memberMap.get(a)) - getLeaderRank(memberMap.get(b));
    return rankDiff !== 0 ? rankDiff : 0;
  });

  return pickMemberByRolePriority(ranked, memberMap) || ranked[0];
}

function selectLeaderPool(pool, count) {
  const selectedLeaders = [];
  const usedIds = new Set();

  // 1. Najpierw maks. dostępnych: kadet -> medyk -> ratownik
  for (const role of LEADER_ROLE_PRIORITY) {
    const candidates = shuffleArray(
      pool.filter((m) => !usedIds.has(m.id) && hasRole(m, role))
    );
    for (const member of candidates) {
      if (selectedLeaders.length >= count) break;
      selectedLeaders.push(member);
      usedIds.add(member.id);
    }
    if (selectedLeaders.length >= count) break;
  }

  // 2. Dopiero gdy brakuje kadetów/medyków/ratowników do liczby patroli
  if (selectedLeaders.length < count) {
    const rest = shuffleArray(pool.filter((m) => !usedIds.has(m.id)));
    for (const member of rest) {
      if (selectedLeaders.length >= count) break;
      selectedLeaders.push(member);
      usedIds.add(member.id);
    }
  }

  return selectedLeaders;
}

export function generatePatrols(selectedMembers, patrolCount) {
  const count = Math.max(1, Math.floor(Number(patrolCount) || 1));
  const pool = shuffleArray(
    (Array.isArray(selectedMembers) ? selectedMembers : []).filter((m) => m && m.id)
  );

  const patrols = Array.from({ length: count }, (_, idx) => ({
    index: idx + 1,
    approved: false,
    memberIds: [],
    leaderId: null,
  }));

  const leaders = selectLeaderPool(pool, count);
  const leaderIdsSet = new Set(leaders.map((m) => m.id));

  leaders.forEach((leader, idx) => {
    patrols[idx].leaderId = leader.id;
    patrols[idx].memberIds.push(leader.id);
  });

  const remaining = pool.filter((m) => !leaderIdsSet.has(m.id));
  remaining.forEach((member, idx) => {
    const targetIdx = (leaders.length + idx) % count;
    patrols[targetIdx].memberIds.push(member.id);
  });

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
    [...counts.entries()].filter(([, c]) => c > 1).map(([id]) => id)
  );

  return { duplicates, patrolMapByMember };
}
