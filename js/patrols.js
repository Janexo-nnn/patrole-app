function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function hasRole(member, role) {
  return Array.isArray(member.roles) && member.roles.includes(role);
}

export function resolveLeaderId(memberIds, memberMap) {
  const members = memberIds.map((id) => memberMap.get(id)).filter(Boolean);
  const cadet = members.find((m) => hasRole(m, 'kadet'));
  if (cadet) return cadet.id;
  const medic = members.find((m) => hasRole(m, 'ratownik') || hasRole(m, 'medyk'));
  return medic ? medic.id : null;
}

export function generatePatrols(selectedMembers, patrolCount) {
  const count = Math.max(1, Math.floor(Number(patrolCount) || 1));
  const patrols = Array.from({ length: count }, (_, idx) => ({
    index: idx + 1,
    memberIds: [],
    leaderId: null,
    approved: false,
  }));

  const pool = shuffle(selectedMembers);
  const usedIds = new Set();

  // 1. Lider (kadet) w każdym patrolu
  for (let i = 0; i < count; i += 1) {
    const cadet = pool.find((m) => !usedIds.has(m.id) && hasRole(m, 'kadet'));
    if (cadet) {
      patrols[i].memberIds.push(cadet.id);
      usedIds.add(cadet.id);
    }
  }

  // 2. Ratownik/medyk jeśli patrol nie ma kadeta z ratownikiem/medykiem
  for (let i = 0; i < count; i += 1) {
    const current = patrols[i].memberIds.map((id) => pool.find((m) => m.id === id)).filter(Boolean);
    const alreadyCovered = current.some((m) => hasRole(m, 'ratownik') || hasRole(m, 'medyk'));
    if (!alreadyCovered) {
      const medic = pool.find((m) => !usedIds.has(m.id) && (hasRole(m, 'ratownik') || hasRole(m, 'medyk')));
      if (medic) {
        patrols[i].memberIds.push(medic.id);
        usedIds.add(medic.id);
      }
    }
  }

  // 3. Awaryjne dowództwo (ratownik/medyk), jeśli brakowało kadetów
  for (let i = 0; i < count; i += 1) {
    if (patrols[i].memberIds.length === 0) {
      const backup = pool.find((m) => !usedIds.has(m.id) && (hasRole(m, 'ratownik') || hasRole(m, 'medyk')));
      if (backup) {
        patrols[i].memberIds.push(backup.id);
        usedIds.add(backup.id);
      }
    }
  }

  // 4. Równomierne rozdysponowanie reszty
  const remaining = pool.filter((m) => !usedIds.has(m.id));
  for (const member of remaining) {
    patrols.sort((a, b) => a.memberIds.length - b.memberIds.length || a.index - b.index);
    patrols[0].memberIds.push(member.id);
  }

  patrols.sort((a, b) => a.index - b.index);
  const memberMap = new Map(selectedMembers.map((m) => [m.id, m]));

  for (const patrol of patrols) {
    const leaderId = resolveLeaderId(patrol.memberIds, memberMap);
    patrol.leaderId = leaderId;
    if (leaderId) {
      patrol.memberIds = [leaderId, ...patrol.memberIds.filter((id) => id !== leaderId)];
    }
  }

  return patrols;
}

export function analyzePatrolDuplicates(patrols) {
  const patrolMapByMember = new Map();
  const duplicates = new Set();

  for (const patrol of patrols) {
    const seenInPatrol = new Set();
    for (const id of patrol.memberIds || []) {
      if (seenInPatrol.has(id)) duplicates.add(id);
      seenInPatrol.add(id);

      const list = patrolMapByMember.get(id) || [];
      if (!list.includes(patrol.index)) list.push(patrol.index);
      patrolMapByMember.set(id, list);
    }
  }

  for (const [id, patrolIndices] of patrolMapByMember.entries()) {
    if (patrolIndices.length > 1) duplicates.add(id);
  }

  return { duplicates, patrolMapByMember };
}