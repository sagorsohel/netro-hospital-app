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
  'online_orders',
  'staff_sales',
  'attendance',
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
  online_orders: 'Online orders',
  staff_sales: 'Staff sales history',
  attendance: 'Staff attendance report',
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
  // all pharmacy roles can fulfill online orders through the app
  if (Array.isArray(user.permissions)) {
    const clean = user.permissions.filter((k) => ALL_PHARMACY_PERMISSIONS.includes(k));
    return clean.includes('online_orders') ? clean : [...clean, 'online_orders'];
  }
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

/** Online order steps (same as the backend) */
export const ORDER_STATUS = {
  pending: { label: 'Order placed', bn: 'অর্ডার করা হয়েছে', icon: 'time', tone: '#0E7490', soft: '#E0F2FE' },
  priced: { label: 'Price set', bn: 'দাম ঠিক হয়েছে', icon: 'pricetag', tone: '#B45309', soft: '#FEF3C7' },
  confirmed: { label: 'Confirmed', bn: 'নিশ্চিত হয়েছে', icon: 'checkmark-done', tone: '#085CA8', soft: '#E4EEF8' },
  packed: { label: 'Packed', bn: 'প্যাক করা হয়েছে', icon: 'cube', tone: '#7C3AED', soft: '#EDE9FE' },
  out_for_delivery: { label: 'Out for delivery', bn: 'ডেলিভারিতে আছে', icon: 'bicycle', tone: '#D97706', soft: '#FEF3C7' },
  ready_for_pickup: { label: 'Ready for pickup', bn: 'নিতে আসুন', icon: 'storefront', tone: '#D97706', soft: '#FEF3C7' },
  completed: { label: 'Delivered', bn: 'পৌঁছে গেছে', icon: 'checkmark-circle', tone: '#008A3D', soft: '#E3F4EA' },
  cancelled: { label: 'Cancelled', bn: 'বাতিল', icon: 'close-circle', tone: '#64748b', soft: '#f1f5f9' },
};
/** steps of an order; prescription orders (orderType 'request') have a 'priced' step before confirm */
export const orderSteps = (fulfillment, orderType) => [
  'pending',
  ...(orderType === 'request' ? ['priced'] : []),
  'confirmed',
  'packed',
  fulfillment === 'pickup' ? 'ready_for_pickup' : 'out_for_delivery',
  'completed',
];
export const ORDER_ACTION_LABEL = {
  priced: 'Send price · দাম পাঠান',
  pending: 'Change the bill · বিল বদলান',
  confirmed: 'Confirm order',
  packed: 'Mark packed',
  out_for_delivery: 'Send for delivery',
  ready_for_pickup: 'Ready for pickup',
  completed: 'Mark delivered',
};

/** "2026-12-11T09:30:00Z" -> "11 Dec, 3:30 PM" */
export const orderTime = (v) => {
  if (!v) return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let h = d.getHours();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(d.getDate()).padStart(2, '0')} ${M[d.getMonth()]}, ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
};

/** medicine units the customer can choose when typing a medicine name */
export const RX_UNITS = [
  { key: 'piece', label: 'পিস' },
  { key: 'strip', label: 'পাতা' },
  { key: 'box', label: 'বক্স' },
];
export const rxUnitLabel = (u) => RX_UNITS.find((x) => x.key === u)?.label || u || '';

/** time left before a prescription order is cancelled on its own: '1 দিন 3 ঘণ্টা' / '45 মিনিট' (null when passed) */
export const timeLeft = (expiresAt, now = Date.now()) => {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d) return `${d} দিন ${h} ঘণ্টা`;
  if (h) return `${h} ঘণ্টা ${m % 60} মিনিট`;
  return `${m} মিনিট`;
};

/** short text of what is in an order (bill lines, or what the customer sent) */
export const orderSummaryText = (o) => {
  const items = Array.isArray(o?.items) ? o.items.filter((i) => i.lineType !== 'unavailable') : [];
  if (items.length) return items.map((i) => `${i.name} ×${i.quantity}`).join(', ');
  const asked = Array.isArray(o?.requestedItems) ? o.requestedItems : [];
  const parts = [];
  if (o?.prescriptionCount) parts.push(`${o.prescriptionCount}টি প্রেসক্রিপশন ছবি`);
  if (asked.length) parts.push(asked.map((r) => r.name).join(', '));
  return parts.join(' · ');
};

const amount = (v) => Number(v) || 0;
/** the discounts of a sale, one row each: member or staff discount, then points */
export const billDiscounts = (inv) => {
  const points = amount(inv?.pointsDiscount);
  const member = amount(inv?.memberDiscount);
  return [
    { label: 'Member discount', amount: member },
    { label: 'Discount', amount: Number((amount(inv?.discountAmount) - points - member).toFixed(2)) },
    { label: `Points used (${inv?.pointsUsed || 0})`, amount: points },
  ].filter((d) => d.amount > 0.004);
};
