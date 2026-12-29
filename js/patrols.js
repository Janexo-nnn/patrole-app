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
  if (unusedIds.length > 0) {
    return pickMemberByRolePriority(unusedIds, memberMap) || unusedIds[0];
  }

  return pickMemberByRolePriority(ids, memberMap) || ids[0];
}

function selectLeaderPool(pool, count) {
  const selectedLeaders = [];
  const usedIds = new Set();

  // 1. Maksymalna liczba liderów wg hierarchii: kadet -> medyk -> ratownik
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

  // 2. Jeśli nadal brakuje liderów (np. osoby bez żadnej z tych ról), dobierz z reszty puli
  if (selectedLeaders.length < count) {
    const fallbackCandidates = shuffleArray(pool.filter((m) => !usedIds.has(m.id)));
    for (const member of fallbackCandidates) {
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

  // Przypisz liderów na górę każdego patrolu
  leaders.forEach((leader, idx) => {
    patrols[idx].leaderId = leader.id;
    patrols[idx].memberIds.push(leader.id);
  });

  // Rozdziel pozostałe osoby równomiernie (zaczynając od patroli z najmniejszą liczbą osób)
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
