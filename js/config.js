export const ROLES = [
  'kadet',
  'wolontariusz',
  'sympatyk',
  'ratownik',
  'medyk',
];

export const STORAGE_KEYS = {
  theme: 'patrole_theme_v1',
  initialized: 'patrole_db_initialized_v1',
  members: 'patrole_members_v2',
  events: 'patrole_events_v1',
};

export const DEFAULT_MEMBERS = [
  { id: 'm1', firstName: 'Jan', lastName: 'Kowalski', roles: ['kadet', 'ratownik'], selected: true },
  { id: 'm2', firstName: 'Anna', lastName: 'Nowak', roles: ['medyk'], selected: true },
  { id: 'm3', firstName: 'Piotr', lastName: 'Wiśniewski', roles: ['kadet'], selected: true },
  { id: 'm4', firstName: 'Katarzyna', lastName: 'Wójcik', roles: ['ratownik'], selected: true },
  { id: 'm5', firstName: 'Tomasz', lastName: 'Kamiński', roles: ['wolontariusz'], selected: true },
  { id: 'm6', firstName: 'Maja', lastName: 'Lewandowska', roles: ['kadet', 'medyk'], selected: true },
  { id: 'm7', firstName: 'Łukasz', lastName: 'Zieliński', roles: ['sympatyk'], selected: true },
  { id: 'm8', firstName: 'Natalia', lastName: 'Szymańska', roles: ['ratownik'], selected: true },
  { id: 'm9', firstName: 'Michał', lastName: 'Woźniak', roles: ['wolontariusz'], selected: true },
  { id: 'm10', firstName: 'Zofia', lastName: 'Dąbrowska', roles: ['kadet'], selected: true },
  { id: 'm11', firstName: 'Kamil', lastName: 'Kozłowski', roles: ['medyk'], selected: true },
  { id: 'm12', firstName: 'Julia', lastName: 'Jankowska', roles: ['wolontariusz'], selected: true },
  { id: 'm13', firstName: 'Adam', lastName: 'Mazur', roles: ['sympatyk'], selected: false },
  { id: 'm14', firstName: 'Oliwia', lastName: 'Krawczyk', roles: ['ratownik'], selected: false },
];