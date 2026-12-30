import { ROLES } from './config.js';
import {
  buildExportPayload,
  cloneData,
  escapeHtml,
  getTodayIsoDate,
  loadEventsFromStorage,
  loadMembersFromStorage,
  loadTheme,
  parseImportedPayload,
  persistEventsToStorage,
  persistMembersToStorage,
  saveTheme,
  sortMembersByLastName,
} from './storage.js';
import { analyzePatrolDuplicates, generatePatrols, resolveLeaderId } from './patrols.js?v=20261230c';

const state = {
  theme: loadTheme(),
  members: [],
  savedMembersSnapshot: [],
  hasUnsavedMemberChanges: false,
  pendingViewAfterLeave: null,
  events: [],
  activeView: 'home',
  editingMemberId: null,
  editingPatrolIndex: null,
  editingEventId: null,
  activeEvent: {
    id: null,
    name: '',
    date: getTodayIsoDate(),
    patrolCount: 3,
    patrols: [],
  },
};

function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 2400);
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  const btn = document.getElementById('btn-theme-toggle');
  if (btn) btn.textContent = state.theme === 'dark' ? 'Jasny' : 'Ciemny';
}

function openModal(id) {
  document.getElementById(id)?.classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id)?.classList.add('hidden');
}

function setMembersDirty(dirty) {
  state.hasUnsavedMemberChanges = dirty;
  const pill = document.getElementById('unsaved-status');
  if (!pill) return;
  pill.textContent = dirty ? 'Masz niezapisane zmiany w bazie' : 'Wszystkie zmiany zapisane';
  pill.classList.toggle('dirty', dirty);
}

export function showView(viewName, { force = false } = {}) {
  if (!force && state.activeView === 'members' && viewName !== 'members' && state.hasUnsavedMemberChanges) {
    state.pendingViewAfterLeave = viewName;
    openModal('modal-unsaved-members');
    return;
  }

  state.activeView = viewName;
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${viewName}`));

  if (viewName === 'home') renderHomeCounts();
  if (viewName === 'members') renderMembersView();
  if (viewName === 'patrol-count') renderPatrolCountView();
  if (viewName === 'patrols') renderPatrolsBoard();
  if (viewName === 'saved') renderSavedEvents();
}

function renderHomeCounts() {
  const membersEl = document.getElementById('home-members-count');
  const eventsEl = document.getElementById('home-events-count');
  if (membersEl) membersEl.textContent = `${state.members.length} osób w bazie`;
  if (eventsEl) eventsEl.textContent = `${state.events.length} zapisanych`;
}

function renderMembersView() {
  const listEl = document.getElementById('members-list');
  const selectAllEl = document.getElementById('checkbox-select-all');
  const summaryEl = document.getElementById('members-selected-summary');
  if (!listEl) return;

  const selectedCount = state.members.filter((m) => m.selected).length;
  if (summaryEl) summaryEl.textContent = `Zaznaczono ${selectedCount} z ${state.members.length} osób`;
  if (selectAllEl) {
    selectAllEl.checked = state.members.length > 0 && selectedCount === state.members.length;
  }

  if (state.members.length === 0) {
    listEl.innerHTML = '<div class="card muted">Brak osób w bazie. Kliknij „+ Dodaj nową osobę”.</div>';
    return;
  }

  listEl.innerHTML = state.members
    .map((member) => {
      const badges = (member.roles || [])
        .map((role) => `<span class="badge">${escapeHtml(role)}</span>`)
        .join('');
      return `
        <div class="member-row" data-id="${escapeHtml(member.id)}">
          <input type="checkbox" class="member-check" data-member-check="${escapeHtml(member.id)}" ${member.selected ? 'checked' : ''} />
          <div class="member-info">
            <span class="member-name">${escapeHtml(member.lastName)} ${escapeHtml(member.firstName)}</span>
            <div class="badges">${badges || '<span class="muted">Brak funkcji</span>'}</div>
          </div>
          <button type="button" class="icon-btn" data-edit-member="${escapeHtml(member.id)}" title="Edytuj">✎</button>
        </div>
      `;
    })
    .join('');
}

function renderRoleCheckboxes(selectedRoles) {
  const box = document.getElementById('member-roles-box');
  if (!box) return;
  box.innerHTML = ROLES
    .map((role) => {
      const checked = selectedRoles.includes(role) ? 'checked' : '';
      return `
        <label class="role-option">
          <input type="checkbox" name="memberRole" value="${role}" ${checked} />
          <span>${role}</span>
        </label>
      `;
    })
    .join('');
}

function openMemberModal(memberId = null) {
  state.editingMemberId = memberId;
  const titleEl = document.getElementById('modal-member-title');
  const firstEl = document.getElementById('member-first-name');
  const lastEl = document.getElementById('member-last-name');
  const delBtn = document.getElementById('btn-delete-member');

  if (memberId) {
    const member = state.members.find((m) => m.id === memberId);
    if (!member) return;
    titleEl.textContent = 'Edytuj członka';
    firstEl.value = member.firstName;
    lastEl.value = member.lastName;
    renderRoleCheckboxes(member.roles || []);
    delBtn.classList.remove('hidden');
  } else {
    titleEl.textContent = 'Dodaj nową osobę';
    firstEl.value = '';
    lastEl.value = '';
    renderRoleCheckboxes([]);
    delBtn.classList.add('hidden');
  }
  openModal('modal-member');
}

function renderPatrolCountView() {
  const selectedCount = state.members.filter((m) => m.selected).length;
  const info = document.getElementById('patrol-count-selected-info');
  if (info) info.textContent = `${selectedCount} zaznaczonych`;
  document.getElementById('input-event-name').value = state.activeEvent.name || '';
  document.getElementById('input-event-date').value = state.activeEvent.date || getTodayIsoDate();
}

function startPatrolsGeneration(count) {
  const selected = state.members.filter((m) => m.selected);
  if (selected.length === 0) {
    showToast('Zaznacz co najmniej jedną osobę w bazie.');
    return;
  }

  state.activeEvent.name = document.getElementById('input-event-name').value.trim() || 'Zabezpieczenie';
  state.activeEvent.date = document.getElementById('input-event-date').value || getTodayIsoDate();
  state.activeEvent.patrolCount = count;
  state.activeEvent.patrols = generatePatrols(selected, count);
  showView('patrols');
}

function renderPatrolsBoard() {
  const board = document.getElementById('patrols-board');
  const banner = document.getElementById('duplicate-banner');
  if (!board) return;

  document.getElementById('active-event-name').value = state.activeEvent.name || '';
  document.getElementById('active-event-date').value = state.activeEvent.date || getTodayIsoDate();

  const memberMap = new Map(state.members.map((m) => [m.id, m]));
  const { duplicates } = analyzePatrolDuplicates(state.activeEvent.patrols);

  if (duplicates.size > 0) {
    const names = [...duplicates]
      .map((id) => memberMap.get(id))
      .filter(Boolean)
      .map((m) => `${m.lastName} ${m.firstName}`);
    banner.textContent = `Uwaga: osoby dublujące się w więcej niż jednym patrolu: ${names.join(', ')}. Przycisk „Zatwierdź” jest zablokowany.`;
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }

  const usedLeaderIds = new Set();

  board.innerHTML = (state.activeEvent.patrols || [])
    .map((patrol) => {
      const memberIds = Array.isArray(patrol.memberIds) ? patrol.memberIds : [];
      const hasDupInPatrol = memberIds.some((id) => duplicates.has(id));

      const currentLeaderValid =
        patrol.leaderId &&
        memberIds.includes(patrol.leaderId) &&
        !usedLeaderIds.has(patrol.leaderId);

      const leaderId = currentLeaderValid
        ? patrol.leaderId
        : resolveLeaderId(memberIds, memberMap, usedLeaderIds);

      patrol.leaderId = leaderId;
      if (leaderId) usedLeaderIds.add(leaderId);

      const orderedMemberIds = leaderId
        ? [leaderId, ...memberIds.filter((id) => id !== leaderId)]
        : memberIds;

      const rows = orderedMemberIds
        .map((id) => {
          const m = memberMap.get(id);
          if (!m) return '';
          const isLeader = id === leaderId;
          const isDup = duplicates.has(id);
          const rolesText = (m.roles || []).join(', ');
          return `
            <div class="patrol-member ${isLeader ? 'leader' : ''} ${isDup ? 'duplicate' : ''}">
              ${escapeHtml(m.lastName)} ${escapeHtml(m.firstName)}
              ${isLeader ? ' ★' : ''}
              ${isDup ? '<span class="dup-tag">Duplikat</span>' : ''}
              ${rolesText ? `<div class="muted">${escapeHtml(rolesText)}</div>` : ''}
            </div>
          `;
        })
        .join('');

      return `
        <article class="patrol-card ${patrol.approved ? 'approved' : ''}">
          <strong>Patrol ${patrol.index}</strong>
          ${rows || '<div class="muted">Brak osób</div>'}
          <div class="patrol-actions">
            <button type="button" class="btn btn-success" data-approve-patrol="${patrol.index}" ${hasDupInPatrol ? 'disabled' : ''}>
              ${patrol.approved ? '✓ Zatwierdzono' : 'Zatwierdź'}
            </button>
            <button type="button" class="btn btn-secondary" data-edit-patrol="${patrol.index}">Edytuj skład</button>
          </div>
        </article>
      `;
    })
    .join('');
}

function openEditPatrolModal(patrolIndex) {
  state.editingPatrolIndex = patrolIndex;
  const patrol = state.activeEvent.patrols.find((p) => p.index === patrolIndex);
  if (!patrol) return;

  document.getElementById('modal-edit-patrol-title').textContent = `Edytuj skład — Patrol ${patrolIndex}`;
  const memberMap = new Map(state.members.map((m) => [m.id, m]));
  const { patrolMapByMember } = analyzePatrolDuplicates(state.activeEvent.patrols);

  const currentList = document.getElementById('edit-patrol-members');
  currentList.innerHTML = patrol.memberIds.length
    ? patrol.memberIds
        .map((id) => {
          const m = memberMap.get(id);
          if (!m) return '';
          return `
            <div class="stack-item">
              <span>${escapeHtml(m.lastName)} ${escapeHtml(m.firstName)}</span>
              <button type="button" class="btn btn-danger" data-remove-from-patrol="${escapeHtml(id)}">Usuń</button>
            </div>
          `;
        })
        .join('')
    : '<div class="muted">Patrol jest pusty.</div>';

  const addList = document.getElementById('edit-patrol-add-list');
  addList.innerHTML = state.members
    .map((m) => {
      const assigned = (patrolMapByMember.get(m.id) || []).filter((idx) => idx !== patrolIndex);
      const tag = assigned.length ? ` <span class="muted">(Już w Patrolu ${assigned.join(', ')})</span>` : '';
      return `
        <div class="stack-item">
          <span>${escapeHtml(m.lastName)} ${escapeHtml(m.firstName)}${tag}</span>
          <button type="button" class="btn btn-secondary" data-add-to-patrol="${escapeHtml(m.id)}">Dodaj</button>
        </div>
      `;
    })
    .join('');

  openModal('modal-edit-patrol');
}

function saveActiveEvent() {
  const { duplicates } = analyzePatrolDuplicates(state.activeEvent.patrols);
  if (duplicates.size > 0) {
    showToast('Nie można zapisać: usuń duplikaty osób między patrolami.');
    return;
  }

  const name = document.getElementById('active-event-name').value.trim() || 'Zabezpieczenie';
  const date = document.getElementById('active-event-date').value || getTodayIsoDate();

  const existingIndex = state.events.findIndex((e) => e.id === state.activeEvent.id);
  const record = {
    id: state.activeEvent.id || `ev_${Date.now()}`,
    name,
    date,
    createdAt: existingIndex >= 0 ? state.events[existingIndex].createdAt : Date.now(),
    patrols: cloneData(state.activeEvent.patrols),
  };

  if (existingIndex >= 0) state.events[existingIndex] = record;
  else state.events.unshift(record);

  state.events = persistEventsToStorage(state.events);
  state.activeEvent.id = record.id;
  state.activeEvent.name = name;
  state.activeEvent.date = date;
  renderHomeCounts();
  showToast('Zapisano zabezpieczenie.');
}

function renderSavedEvents() {
  const container = document.getElementById('saved-events-list');
  if (!container) return;

  if (state.events.length === 0) {
    container.innerHTML = '<div class="card muted">Brak zapisanych zabezpieczeń.</div>';
    return;
  }

  const memberMap = new Map(state.members.map((m) => [m.id, m]));
  container.innerHTML = state.events
    .map((ev) => {
      const approvedCount = (ev.patrols || []).filter((p) => p.approved).length;
      const totalPatrols = (ev.patrols || []).length;
      return `
        <article class="event-card">
          <div class="event-card-top">
            <div>
              <strong>${escapeHtml(ev.name)}</strong>
              <div class="muted">${escapeHtml(ev.date)} • Zatwierdzone: ${approvedCount}/${totalPatrols}</div>
            </div>
          </div>
          <div class="event-actions">
            <button type="button" class="btn btn-primary" data-open-event="${escapeHtml(ev.id)}">Otwórz skład</button>
            <button type="button" class="btn btn-secondary" data-edit-event-meta="${escapeHtml(ev.id)}">Edytuj nazwę/datę</button>
            <button type="button" class="btn btn-danger" data-delete-event="${escapeHtml(ev.id)}">Usuń</button>
          </div>
        </article>
      `;
    })
    .join('');

  void memberMap;
}

function bindEvents() {
  document.getElementById('btn-logo-home')?.addEventListener('click', () => showView('home'));
  document.querySelectorAll('[data-back-home]').forEach((btn) => {
    btn.addEventListener('click', () => showView('home'));
  });

  document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveTheme(state.theme);
    applyTheme();
  });

  document.getElementById('tile-create-patrols')?.addEventListener('click', () => showView('patrol-count'));
  document.getElementById('tile-members')?.addEventListener('click', () => showView('members'));
  document.getElementById('tile-saved-events')?.addEventListener('click', () => showView('saved'));

  document.getElementById('checkbox-select-all')?.addEventListener('change', (e) => {
    const checked = e.target.checked;
    state.members = state.members.map((m) => ({ ...m, selected: checked }));
    setMembersDirty(true);
    renderMembersView();
  });

  document.getElementById('members-list')?.addEventListener('change', (e) => {
    const id = e.target.dataset.memberCheck;
    if (!id) return;
    state.members = state.members.map((m) => (m.id === id ? { ...m, selected: e.target.checked } : m));
    setMembersDirty(true);
    renderMembersView();
  });

  document.getElementById('members-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-edit-member]');
    if (!btn) return;
    openMemberModal(btn.dataset.editMember);
  });

  document.getElementById('btn-open-add-member')?.addEventListener('click', () => openMemberModal(null));

  document.getElementById('form-member')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const firstName = document.getElementById('member-first-name').value.trim();
    const lastName = document.getElementById('member-last-name').value.trim();
    if (!firstName || !lastName) return;
    const roles = [...document.querySelectorAll('input[name="memberRole"]:checked')].map((el) => el.value);

    if (state.editingMemberId) {
      state.members = state.members.map((m) =>
        m.id === state.editingMemberId ? { ...m, firstName, lastName, roles } : m
      );
    } else {
      state.members.push({
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        firstName,
        lastName,
        roles,
        selected: true,
      });
    }
    state.members = sortMembersByLastName(state.members);
    setMembersDirty(true);
    closeModal('modal-member');
    renderMembersView();
  });

  document.getElementById('btn-delete-member')?.addEventListener('click', () => {
    if (!state.editingMemberId) return;
    state.members = state.members.filter((m) => m.id !== state.editingMemberId);
    setMembersDirty(true);
    closeModal('modal-member');
    renderMembersView();
  });

  document.getElementById('btn-delete-selected-members')?.addEventListener('click', () => {
    const selectedCount = state.members.filter((m) => m.selected).length;
    if (selectedCount === 0) {
      showToast('Najpierw zaznacz osoby do usunięcia.');
      return;
    }
    const textEl = document.getElementById('confirm-delete-selected-text');
    if (textEl) {
      textEl.textContent = `Czy na pewno chcesz usunąć wybrane osoby? (${selectedCount})`;
    }
    openModal('modal-confirm-delete-selected');
  });

  document.getElementById('btn-confirm-delete-selected-yes')?.addEventListener('click', () => {
    const beforeCount = state.members.length;
    state.members = state.members.filter((m) => !m.selected);
    const removedCount = beforeCount - state.members.length;
    closeModal('modal-confirm-delete-selected');
    if (removedCount === 0) return;
    setMembersDirty(true);
    renderMembersView();
    showToast(`Usunięto ${removedCount} osób (kliknij „Zapisz zmiany w bazie”, aby utrwalić).`);
  });

  document.getElementById('btn-save-db')?.addEventListener('click', () => {
    state.members = persistMembersToStorage(state.members);
    state.savedMembersSnapshot = cloneData(state.members);
    setMembersDirty(false);
    renderHomeCounts();
    showToast('Zapisano zmiany w bazie.');
  });

  document.getElementById('btn-reset-default')?.addEventListener('click', () => openModal('modal-confirm-reset'));
  document.getElementById('btn-confirm-reset-yes')?.addEventListener('click', () => {
    localStorage.removeItem('patrole_db_initialized_v1');
    state.members = loadMembersFromStorage();
    state.savedMembersSnapshot = cloneData(state.members);
    setMembersDirty(false);
    closeModal('modal-confirm-reset');
    renderMembersView();
    renderHomeCounts();
    showToast('Przywrócono bazę domyślną.');
  });

  document.getElementById('btn-unsaved-save-exit')?.addEventListener('click', () => {
    state.members = persistMembersToStorage(state.members);
    state.savedMembersSnapshot = cloneData(state.members);
    setMembersDirty(false);
    closeModal('modal-unsaved-members');
    const next = state.pendingViewAfterLeave || 'home';
    state.pendingViewAfterLeave = null;
    showView(next, { force: true });
  });

  document.getElementById('btn-unsaved-discard-exit')?.addEventListener('click', () => {
    state.members = cloneData(state.savedMembersSnapshot);
    setMembersDirty(false);
    closeModal('modal-unsaved-members');
    const next = state.pendingViewAfterLeave || 'home';
    state.pendingViewAfterLeave = null;
    showView(next, { force: true });
  });

  document.getElementById('btn-export-json')?.addEventListener('click', () => {
    const payload = buildExportPayload(state.members, state.events);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `baza-patrole-${getTodayIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('input-import-json')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = parseImportedPayload(await file.text());
      state.members = persistMembersToStorage(imported.members);
      state.savedMembersSnapshot = cloneData(state.members);
      setMembersDirty(false);
      if (imported.events) {
        state.events = persistEventsToStorage(imported.events);
      }
      renderMembersView();
      renderHomeCounts();
      showToast('Zaimportowano bazę JSON.');
    } catch {
      showToast('Błąd importu pliku JSON.');
    } finally {
      e.target.value = '';
    }
  });

  document.querySelectorAll('[data-quick-count]').forEach((btn) => {
    btn.addEventListener('click', () => startPatrolsGeneration(Number(btn.dataset.quickCount)));
  });

  document.getElementById('form-custom-count')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const count = Number(document.getElementById('input-custom-count').value);
    if (!Number.isInteger(count) || count < 1) {
      showToast('Podaj liczbę patroli >= 1.');
      return;
    }
    startPatrolsGeneration(count);
  });

  document.getElementById('btn-regenerate-patrols')?.addEventListener('click', () => {
    startPatrolsGeneration(state.activeEvent.patrolCount || 1);
  });

  document.getElementById('btn-save-event')?.addEventListener('click', saveActiveEvent);

  document.getElementById('patrols-board')?.addEventListener('click', (e) => {
    const approveBtn = e.target.closest('[data-approve-patrol]');
    if (approveBtn && !approveBtn.disabled) {
      const idx = Number(approveBtn.dataset.approvePatrol);
      const { duplicates } = analyzePatrolDuplicates(state.activeEvent.patrols);
      const patrol = state.activeEvent.patrols.find((p) => p.index === idx);
      if (!patrol || patrol.memberIds.some((id) => duplicates.has(id))) return;
      patrol.approved = !patrol.approved;
      renderPatrolsBoard();
      return;
    }

    const editBtn = e.target.closest('[data-edit-patrol]');
    if (editBtn) openEditPatrolModal(Number(editBtn.dataset.editPatrol));
  });

  document.getElementById('modal-edit-patrol')?.addEventListener('click', (e) => {
    const patrol = state.activeEvent.patrols.find((p) => p.index === state.editingPatrolIndex);
    if (!patrol) return;

    const removeId = e.target.closest('[data-remove-from-patrol]')?.dataset.removeFromPatrol;
    if (removeId) {
      patrol.memberIds = patrol.memberIds.filter((id) => id !== removeId);
      patrol.leaderId = null;
      patrol.approved = false;
      openEditPatrolModal(patrol.index);
      renderPatrolsBoard();
      return;
    }

    const addId = e.target.closest('[data-add-to-patrol]')?.dataset.addToPatrol;
    if (addId) {
      if (!patrol.memberIds.includes(addId)) patrol.memberIds.push(addId);
      patrol.leaderId = null;
      patrol.approved = false;
      openEditPatrolModal(patrol.index);
      renderPatrolsBoard();
    }
  });

  document.getElementById('saved-events-list')?.addEventListener('click', (e) => {
    const openId = e.target.closest('[data-open-event]')?.dataset.openEvent;
    if (openId) {
      const ev = state.events.find((item) => item.id === openId);
      if (!ev) return;
      state.activeEvent = {
        id: ev.id,
        name: ev.name,
        date: ev.date,
        patrolCount: (ev.patrols || []).length || 1,
        patrols: cloneData(ev.patrols || []),
      };
      showView('patrols');
      return;
    }

    const editId = e.target.closest('[data-edit-event-meta]')?.dataset.editEventMeta;
    if (editId) {
      const ev = state.events.find((item) => item.id === editId);
      if (!ev) return;
      state.editingEventId = ev.id;
      document.getElementById('edit-event-name').value = ev.name;
      document.getElementById('edit-event-date').value = ev.date;
      openModal('modal-edit-event');
      return;
    }

    const delId = e.target.closest('[data-delete-event]')?.dataset.deleteEvent;
    if (delId) {
      state.events = persistEventsToStorage(state.events.filter((item) => item.id !== delId));
      renderSavedEvents();
      renderHomeCounts();
    }
  });

  document.getElementById('form-edit-event')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('edit-event-name').value.trim();
    const date = document.getElementById('edit-event-date').value;
    if (!name || !date || !state.editingEventId) return;
    state.events = persistEventsToStorage(
      state.events.map((ev) => (ev.id === state.editingEventId ? { ...ev, name, date } : ev))
    );
    closeModal('modal-edit-event');
    renderSavedEvents();
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
}

export function initApp() {
  applyTheme();
  state.members = loadMembersFromStorage();
  state.savedMembersSnapshot = cloneData(state.members);
  state.events = loadEventsFromStorage();
  setMembersDirty(false);
  bindEvents();
  renderHomeCounts();
}
