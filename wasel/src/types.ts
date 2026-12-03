export type OrderStatus = "new" | "assigned" | "picked" | "delivered" | "cancelled";
export type DriverStatus = "available" | "busy" | "offline";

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
  deliveredAt?: number;
  trackingToken?: string;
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
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
}

export interface Restaurant {
  id: string;
  name: string;
  phone: string;
  address: string;
  lat: number;
  lng: number;
}

export interface AppData {
  orders: Order[];
  drivers: Driver[];
  customers: Customer[];
  restaurants: Restaurant[];
  nextOrderNumber: number;
}
