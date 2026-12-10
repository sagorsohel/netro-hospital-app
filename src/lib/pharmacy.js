/** Pharmacy pages a staff member can be allowed (same keys as the web pharmacy / backend) */
export const ALL_PHARMACY_PERMISSIONS = [
  'dashboard',
  'pos',
  'inventory',
  'stock_in',
  'purchases',
  'invoices',
  'customers',
  'profit_loss',
  'expenses',
  'suppliers',
  'product_settings',
];

export const PERMISSION_LABELS = {
  dashboard: 'Dashboard',
  pos: 'POS billing',
  inventory: 'Medicine stock',
  stock_in: 'Add medicine',
  purchases: 'Purchase history',
  invoices: 'Sales & invoices',
  customers: 'Patients',
  profit_loss: 'Profit & loss',
  expenses: 'Expenses',
  suppliers: 'Suppliers',
  product_settings: 'Product settings',
};

export const ROLE_LABELS = {
  owner: 'Owner',
  manager: 'Manager',
  pharmacist: 'Pharmacist',
  cashier: 'Cashier',
  staff: 'Staff',
};
export const roleLabel = (r) => ROLE_LABELS[r] || (r ? r[0].toUpperCase() + r.slice(1) : 'Staff');

/** What this user may open: owner/manager everything; others their saved list (older accounts: everything) */
export const userPermissions = (user) => {
  if (!user) return [];
  if (user.role === 'owner' || user.role === 'manager') return ALL_PHARMACY_PERMISSIONS;
  if (Array.isArray(user.permissions)) return user.permissions.filter((k) => ALL_PHARMACY_PERMISSIONS.includes(k));
  return ALL_PHARMACY_PERMISSIONS;
};

/** Phone digits for comparing numbers: "+880 1712-345678" -> "01712345678" */
export const phoneDigits = (v) => {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('880') && d.length === 13) d = d.slice(2);
  else if (d.length === 10 && d.startsWith('1')) d = `0${d}`;
  return d;
};
export const samePhone = (a, b) => {
  const x = phoneDigits(a);
  const y = phoneDigits(b);
  return x.length >= 10 && y.length >= 10 && x.slice(-10) === y.slice(-10);
};

/** Expiry status of a medicine (dates are YYYY-MM-DD) */
export const expiryInfo = (date) => {
  if (!date) return { tone: 'none', label: 'No expiry', days: null };
  const d = new Date(`${date}T00:00:00`);
  const days = Math.floor((d.getTime() - Date.now()) / 86400000);
  if (Number.isNaN(days)) return { tone: 'none', label: date, days: null };
  if (days < 0) return { tone: 'expired', label: 'Expired', days };
  if (days <= 90) return { tone: 'soon', label: `${days}d left`, days };
  return { tone: 'ok', label: date, days };
};
