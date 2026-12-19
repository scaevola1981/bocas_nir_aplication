// consumablesStore.js - Reguli locale de auto-excludere pentru consumabile (100% localStorage)

const STORAGE_KEY = 'bocas_consumables_rules_v1';
export const DEFAULT_CONSUMABLE_RULES = ['PUNGA', 'SACOSA', 'TAXA VERDE', 'TIMBRU VERDE'];

function hasLocalStorage() {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
}

export function normalizeRuleKeyword(str) {
  if (!str) return '';
  return String(str)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getConsumableRules() {
  if (!hasLocalStorage()) return [...DEFAULT_CONSUMABLE_RULES];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [...DEFAULT_CONSUMABLE_RULES];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_CONSUMABLE_RULES];
    return parsed.map(normalizeRuleKeyword).filter(Boolean);
  } catch {
    return [...DEFAULT_CONSUMABLE_RULES];
  }
}

function saveRules(rules) {
  const unique = Array.from(new Set(rules.map(normalizeRuleKeyword).filter(Boolean)));
  if (hasLocalStorage()) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
  }
  return unique;
}

export function addConsumableRule(keyword) {
  const norm = normalizeRuleKeyword(keyword);
  if (!norm) return getConsumableRules();
  const current = getConsumableRules();
  if (current.includes(norm)) return current;
  return saveRules([...current, norm]);
}

export function removeConsumableRule(keyword) {
  const norm = normalizeRuleKeyword(keyword);
  const current = getConsumableRules();
  return saveRules(current.filter((r) => r !== norm));
}

export function resetConsumableRules() {
  return saveRules(DEFAULT_CONSUMABLE_RULES);
}

export function applyConsumableRules(items = [], rules = getConsumableRules()) {
  if (!Array.isArray(items)) return [];
  const normalizedRules = (rules || []).map(normalizeRuleKeyword).filter(Boolean);
  if (normalizedRules.length === 0) {
    return items.map((item) => ({ ...item, autoExcluded: false, autoExcludedRule: null }));
  }

  return items.map((item) => {
    const normName = normalizeRuleKeyword(item?.name || '');
    const matchedRule = normalizedRules.find((rule) => normName.includes(rule));
    if (matchedRule) {
      return {
        ...item,
        selected: false,
        autoExcluded: true,
        autoExcludedRule: matchedRule
      };
    }
    return {
      ...item,
      autoExcluded: false,
      autoExcludedRule: null
    };
  });
}
