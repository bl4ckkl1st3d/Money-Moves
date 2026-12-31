// Starting data for a new user (DATABASE.md §2). The category tree is the user's Wallet tree.

export const slug = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'x'

/** Deterministic IDs so seeding twice (two devices) never duplicates. */
export const groupId = (group) => `cat_${slug(group)}`
export const subId = (group, name) => (name === group ? groupId(group) : `cat_${slug(group)}__${slug(name)}`)

// [group, kind, icon, subcategories]
export const CATEGORY_TREE = [
  ['Food & Drinks', 'expense', 'utensils', ['Bar, cafe', 'Restaurant, fast-food', 'Groceries']],
  ['Shopping', 'expense', 'shopping-bag', ['Stationery, tools', 'Electronics, accessories', 'Clothes & Footwear']],
  ['Housing', 'expense', 'house', ['Energy, utilities']],
  ['Transportation', 'expense', 'bus', ['Public transport']],
  ['Vehicle', 'expense', 'car', ['Vehicle maintenance', 'Parking', 'Fuel']],
  [
    'Life & Entertainment',
    'expense',
    'party-popper',
    [
      'Alcohol, tobacco',
      'Charity, gifts',
      'Holiday, trips, hotels',
      'Books, audio, subscriptions',
      'Hobbies',
      'Active sport, fitness',
      'Wellness, beauty',
      'Health care, doctor',
    ],
  ],
  ['Communication, PC', 'expense', 'monitor', ['Software, apps, games', 'Internet']],
  ['Financial expenses', 'expense', 'landmark', ['Charges, Fees', 'Loans, interests']],
  ['Investments', 'expense', 'chart-line', ['Financial investments']],
  ['Income', 'income', 'banknote', ['Gifts', 'Refunds (tax, purchase)', 'Wage, invoices']],
  ['Others', 'expense', 'ellipsis', ['Missing']],
  ['Unknown', 'expense', 'circle-help', ['Unknown expense']],
]

/** Flat list of category docs: { id, name, parentId, kind, icon, order, archived }. */
export function seedCategories() {
  const out = []
  CATEGORY_TREE.forEach(([group, kind, icon, subs], gi) => {
    out.push({ id: groupId(group), name: group, parentId: null, kind, icon, order: gi * 100, archived: false })
    subs.forEach((name, si) =>
      out.push({ id: subId(group, name), name, parentId: groupId(group), kind, icon, order: gi * 100 + si + 1, archived: false }),
    )
  })
  return out
}

export const DEFAULT_ACCOUNT_ID = 'cash'
export const defaultAccount = (today) => ({
  id: DEFAULT_ACCOUNT_ID,
  name: 'Cash',
  type: 'Cash',
  openingBalance: 0,
  openingDate: today,
  balance: 0,
  icon: 'wallet',
  order: 0,
  archived: false,
})

// Group colours, taken from the user's Wallet export so charts look the way they're used to.
// Keyed by group name; custom groups fall back to FALLBACK_COLORS by position.
export const CATEGORY_COLORS = {
  'Food & Drinks': '#f44336',
  Shopping: '#4fc3f7',
  Housing: '#ffa726',
  Transportation: '#78909c',
  Vehicle: '#aa00ff',
  'Life & Entertainment': '#64dd17',
  'Communication, PC': '#536dfe',
  'Financial expenses': '#00bfa5',
  Investments: '#ff4081',
  Income: '#fbc02d',
  Others: '#9e9e9e',
  Unknown: '#d0d0d0',
}
const FALLBACK_COLORS = ['#26c6da', '#8d6e63', '#ec407a', '#7e57c2', '#9ccc65', '#ffca28']

/** Colour for a top-level category (a category doc or just its name). */
export function categoryColor(group, index = 0) {
  const name = typeof group === 'string' ? group : group?.name
  return CATEGORY_COLORS[name] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]
}

// "Nature of spending" (Wallet-style): every expense category is a Must, a Need or a Want.
// Defaults by category name; a category doc may override with its own `nature` field later.
// A subcategory not listed falls back to its group's nature, and anything unknown counts as a Want.
export const NATURES = ['must', 'need', 'want']
const DEFAULT_NATURE = {
  // must: keeps the lights on
  Housing: 'must',
  'Energy, utilities': 'must',
  Groceries: 'must',
  Transportation: 'must',
  'Public transport': 'must',
  Fuel: 'must',
  'Health care, doctor': 'must',
  Internet: 'must',
  'Financial expenses': 'must',
  'Loans, interests': 'must',
  'Charges, Fees': 'must',
  // need: useful, but how much is up to you
  'Food & Drinks': 'need',
  'Restaurant, fast-food': 'need',
  Vehicle: 'need',
  'Vehicle maintenance': 'need',
  Parking: 'need',
  'Clothes & Footwear': 'need',
  'Stationery, tools': 'need',
  'Communication, PC': 'need',
  'Software, apps, games': 'need',
  'Books, audio, subscriptions': 'need',
  'Active sport, fitness': 'need',
  'Wellness, beauty': 'need',
  Investments: 'need',
  'Financial investments': 'need',
  // want: everything else (bar, gifts, trips, hobbies, gadgets…)
}

/** 'must' | 'need' | 'want' for a category doc (sub → own name, then its group). */
export function natureOf(category, categoryById) {
  if (!category) return 'want'
  if (category.nature) return category.nature
  if (DEFAULT_NATURE[category.name]) return DEFAULT_NATURE[category.name]
  const group = category.parentId ? categoryById.get(category.parentId) : null
  return group?.nature ?? DEFAULT_NATURE[group?.name] ?? 'want'
}
