import type { OrderStatus } from "@twiggy-genie/database";
import type { DeliveryEtaEstimate } from "../delivery/delivery.types.js";

export interface CartSnapshotItem {
  dishId: string;
  dishName: string;
  quantity: number;
  unitPrice: string;
  itemSubtotal: string;
}

export interface CartSnapshot {
  cartId: string;
  restaurantId: string;
  items: CartSnapshotItem[];
}

export interface AddressSnapshot {
  id: string;
  label: string;
  recipientName: string;
  phoneNumber: string;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  latitude: string | null;
  longitude: string | null;
}

export interface PricingSnapshot {
  subtotal: string;
  deliveryFee: string;
  platformFee: string;
  tax: string;
  discount: string;
  total: string;
  currency: "INR";
  itemCount: number;
  highValueThreshold: string;
  requiresHighValueApproval: boolean;
}

export interface OrderConfirmationRecord {
  id: string;
  confirmationIdHash: string;
  userId: string;
  cartId: string;
  restaurantId: string;
  deliveryAddressId: string;
  pricingSnapshot: PricingSnapshot;
  cartSnapshot: CartSnapshot;
  addressSnapshot: AddressSnapshot;
  specialInstructions: string | null;
  estimatedDeliveryMinutes: number | null;
  requiresHighValueApproval: boolean;
  highValueApprovedAt: Date | null;
  expiresAt: Date;
  consumedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  dishId: string;
  dishNameSnapshot: string;
  quantity: number;
  unitPriceSnapshot: string;
  itemSubtotal: string;
  createdAt: Date;
}

export interface OrderStatusHistoryRecord {
  id: string;
  orderId: string;
  previousStatus: OrderStatus | null;
  newStatus: OrderStatus;
  description: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface OrderCancellationRecord {
  id: string;
  orderId: string;
  userId: string;
  reason: string;
  cancelledAt: Date;
}

export interface OrderRestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  restaurantId: string;
  deliveryAddressId: string;
  deliveryAddressSnapshot: AddressSnapshot;
  confirmationId: string;
  status: OrderStatus;
  subtotal: string;
  deliveryFee: string;
  platformFee: string;
  tax: string;
  discount: string;
  total: string;
  currency: string;
  specialInstructions: string | null;
  estimatedDeliveryMinutes: number | null;
  simulatorNextTransitionAt: Date | null;
  placedAt: Date;
  acceptedAt: Date | null;
  preparingAt: Date | null;
  outForDeliveryAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  restaurant: OrderRestaurantSummary;
  items: OrderItemRecord[];
  statusHistory: OrderStatusHistoryRecord[];
  cancellation: OrderCancellationRecord | null;
}

export interface OrderPreviewResponse {
  confirmationId: string;
  expiresAt: string;
  requiresHighValueApproval: boolean;
  highValueThreshold: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    isOpen: boolean;
  };
  deliveryAddress: AddressSnapshot;
  items: CartSnapshotItem[];
  pricing: {
    subtotal: string;
    deliveryFee: string;
    platformFee: string;
    tax: string;
    discount: string;
    total: string;
    currency: "INR";
  };
  estimatedDeliveryMinutes: number | null;
  etaDetails: DeliveryEtaEstimate | null;
  specialInstructions: string | null;
}

export interface ListOrdersFilter {
  status?: OrderStatus;
  page: number;
  limit: number;
  fromDate?: Date;
  toDate?: Date;
}
