import { PO_STATUSES } from '../constants/enums.js';
import { ActivityLog, Product, PurchaseOrder } from '../models/index.js';
import { receivedLineValue, toSafeNumber } from '../utils/money.js';
import { istDate, istDayStart } from '../utils/time.js';
import { forViewer } from './activity.service.js';
import { LOW_STOCK, activeVendorIds } from './product.service.js';

// Committed procurement value counts these statuses (SPECIFICATION.md §9a, CR-26).
export const COMMITTED_STATUSES = ['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'];
const TREND_MONTHS = 6;
const USER_FIELDS = 'name role';

// Sums run in BigInt and are checked once at the end (D-02).
// shortcut: scans committed POs on each request; move to a stored rollup if PO volume grows large.
async function monetaryTotals() {
  let committed = 0n;
  let received = 0n;
  const cursor = PurchaseOrder.find({ status: { $in: COMMITTED_STATUSES } })
    .select('totalPaise items.lineTotalPaise items.orderedQuantity items.receivedQuantity')
    .lean()
    .cursor();
  for await (const po of cursor) {
    committed += BigInt(po.totalPaise);
    for (const item of po.items) {
      if (item.receivedQuantity > 0) {
        received += BigInt(
          receivedLineValue(item.lineTotalPaise, item.receivedQuantity, item.orderedQuantity),
        );
      }
    }
  }
  return {
    committedValuePaise: toSafeNumber(committed),
    receivedValuePaise: toSafeNumber(received),
  };
}

async function statusBreakdown() {
  const rows = await PurchaseOrder.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const counts = Object.fromEntries(PO_STATUSES.map((s) => [s, 0]));
  for (const row of rows) counts[row._id] = row.count;
  return counts;
}

export async function getSummary(viewer) {
  const vendorIds = await activeVendorIds();
  const orderable = { isActive: true, vendorId: { $in: vendorIds } };
  const [
    orderableProducts,
    lowStockCount,
    statusCounts,
    money,
    recentPurchaseOrders,
    recentActivity,
  ] = await Promise.all([
    Product.countDocuments(orderable),
    Product.countDocuments({ ...orderable, ...LOW_STOCK }),
    statusBreakdown(),
    monetaryTotals(),
    PurchaseOrder.find()
      .select('poNumber status totalPaise vendorId createdBy createdAt')
      .sort({ createdAt: -1, _id: -1 })
      .limit(5)
      .populate('vendorId', 'vendorCode name status')
      .populate('createdBy', USER_FIELDS)
      .lean(),
    ActivityLog.find()
      .sort({ createdAt: -1, _id: -1 })
      .limit(5)
      .populate('actorId', USER_FIELDS)
      .lean(),
  ]);
  return {
    activeVendors: vendorIds.length,
    orderableProducts,
    lowStockCount,
    pendingApprovals: statusCounts.PENDING_APPROVAL,
    ...money,
    statusBreakdown: statusCounts,
    recentPurchaseOrders,
    recentActivity: forViewer(viewer, recentActivity),
  };
}

// The last 6 IST calendar months, oldest first, including the current one (D-23).
export function trendMonths(now = new Date()) {
  const [year, month] = istDate(now).split('-').map(Number);
  return Array.from({ length: TREND_MONTHS }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 - (TREND_MONTHS - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

export async function getProcurementTrends() {
  const months = trendMonths();
  const totals = new Map(months.map((m) => [m, { value: 0n, count: 0 }]));
  const pos = await PurchaseOrder.find({
    status: { $in: COMMITTED_STATUSES },
    approvedAt: { $gte: istDayStart(`${months[0]}-01`) },
  })
    .select('totalPaise approvedAt')
    .lean();
  for (const po of pos) {
    const bucket = totals.get(istDate(po.approvedAt).slice(0, 7));
    if (!bucket) continue; // approvedAt after the window (clock skew between hosts)
    bucket.value += BigInt(po.totalPaise);
    bucket.count += 1;
  }
  return months.map((month) => ({
    month,
    committedValuePaise: toSafeNumber(totals.get(month).value),
    poCount: totals.get(month).count,
  }));
}
