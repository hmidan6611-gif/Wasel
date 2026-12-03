export type OrderStatus = "new" | "assigned" | "picked" | "delivered" | "cancelled";
export type DriverStatus = "available" | "busy" | "offline";
export type Role = "owner" | "admin" | "dispatcher" | "driver";

export interface Company {
  id: string;
  name: string;
  supportPhone: string;
  inviteCode: string;
  active: boolean;
  requireDriverAccept: boolean;
  requireOtp: boolean;
  requirePhoto: boolean;
  autoAssign: boolean;
  slaMinutes: number;
  driverSharePct: number; // نصيب السائق من رسوم التوصيل
  restaurantCommissionPct: number; // عمولة الشركة من قيمة الطلب
  plan: Plan;
  billingCycle: BillingCycle;
  trialEndsAt: string;
  paidUntil?: string;
  customPrice?: number;
  cashLimit: number; // حد الكاش عند السائق قبل التنبيه
  cashDeductShare: boolean; // السائق يخصم نصيبه من الكاش
}

export type Plan = "trial" | "basic" | "pro" | "enterprise";
export type BillingCycle = "monthly" | "yearly";
export type InvoiceStatus = "pending" | "paid" | "failed" | "cancelled";
export interface Invoice {
  id: string;
  number: number;
  companyId: string;
  plan: Exclude<Plan, "trial">;
  cycle: BillingCycle;
  drivers: number;
  amount: number;
  status: InvoiceStatus;
  method: "gateway" | "manual";
  paymentUrl?: string;
  periodEnd?: string;
  createdAt: string;
  paidAt?: string;
}

export interface Order {
  id: string;
  number: number;
  customerId: string;
  restaurantId: string;
  driverId?: string;
  items: string;
  amount: number; // قيمة الطلب
  deliveryFee: number; // رسوم التوصيل
  address: string;
  notes?: string;
  status: OrderStatus;
  createdAt: number;
  updatedAt: number;
  assignedAt?: number;
  acceptedAt?: number;
  pickedAt?: number;
  deliveredAt?: number;
  cancelledAt?: number;
  cancelReason?: string;
  lat?: number; // موقع التوصيل (اختياري)
  lng?: number;
  paymentMethod: PaymentMethod;
  cashCollected?: number; // الكاش اللي استلمه السائق عند التسليم
  cashKept?: number; // نصيب السائق المخصوم من الكاش
}

export type PaymentMethod = "cash" | "paid";

export interface CashBalance {
  driverId: string;
  collected: number;
  kept: number;
  settled: number;
  due: number; // الباقي على السائق للمكتب
  cashOrders: number;
  sinceLast: number; // طلبات كاش من آخر تسليم
  lastSettlementAt?: number;
  oldestUnsettledAt?: number;
}

export interface CashSettlement {
  id: string;
  driverId: string;
  amount: number;
  note?: string;
  createdAt: number;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  status: DriverStatus;
  lat: number;
  lng: number;
  lastSeen: number;
  userId?: string; // حساب الدخول المرتبط
  commissionPct?: number; // نسبة خاصة (لو فاضية نستخدم نسبة الشركة)
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  lat?: number;
  lng?: number;
}

export interface Restaurant {
  id: string;
  name: string;
  phone: string;
  address: string;
  lat: number;
  lng: number;
  commissionPct?: number;
}

export interface Rating {
  orderId: string;
  driverId?: string;
  driverStars: number;
  serviceStars: number;
  comment?: string;
  createdAt: number;
}

export type ComplaintStatus = "open" | "in_progress" | "resolved";
export interface Complaint {
  id: string;
  orderId?: string;
  customerId?: string;
  driverId?: string;
  source: "customer" | "staff";
  category: string;
  message: string;
  status: ComplaintStatus;
  resolution?: string;
  createdAt: number;
  resolvedAt?: number;
}

export interface Violation {
  id: string;
  driverId: string;
  orderId?: string;
  type: string;
  note?: string;
  points: number;
  createdAt: number;
}

export interface OrderEvent {
  id: number;
  orderId: string;
  type: string;
  driverId?: string;
  note?: string;
  createdAt: number;
}

export interface DeliveryProof {
  orderId: string;
  photoPath?: string;
  signatureSvg?: string;
  lat?: number;
  lng?: number;
  otpVerified: boolean;
  createdAt: number;
}

export interface AppData {
  orders: Order[];
  drivers: Driver[];
  customers: Customer[];
  restaurants: Restaurant[];
  ratings: Rating[];
  complaints: Complaint[];
  violations: Violation[];
  events: OrderEvent[];
  nextOrderNumber: number;
}
