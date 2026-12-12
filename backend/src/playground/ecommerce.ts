export const ecommerceDemoOrders = [
  { id: "KEA-ORD-1042", label: "Wireless headphones · in transit", suggestion: "Where is my order?" },
  { id: "KEA-ORD-3175", label: "Running shoes · refund processing", suggestion: "Where is my refund?" },
  { id: "KEA-ORD-2088", label: "Coffee maker · package arrived damaged", suggestion: "My package arrived damaged. What can I do?" },
  { id: "KEA-ORD-4490", label: "Desk lamp · address can still be changed", suggestion: "I entered the wrong delivery address. Can I fix it?" },
  { id: "KEA-ORD-5501", label: "Backpack · tracking has stalled", suggestion: "My tracking has not updated for three days." },
  { id: "KEA-ORD-6619", label: "Phone case · customer says delivered to wrong place", suggestion: "It says delivered, but the delivery location is wrong and I can’t find my package." },
  { id: "KEA-ORD-7788", label: "Demo lookup timeout · see failure handling", suggestion: "Where is my order?" },
] as const;

export type EcommerceDemoOrderId = typeof ecommerceDemoOrders[number]["id"];

const orderRecords: Record<EcommerceDemoOrderId, Record<string, unknown>> = {
  "KEA-ORD-1042": {
    orderStatus: "shipped",
    item: "Wireless headphones",
    currentLocation: "Portland regional sorting center",
    lastScan: "Today at 08:40 local time",
    estimatedDeliveryInDays: 2,
    trackingStatus: "Moving normally",
  },
  "KEA-ORD-3175": {
    orderStatus: "return received",
    item: "Running shoes",
    refundStatus: "Processing",
    refundRemainingBusinessDays: 2,
    refundMethod: "Original payment method",
  },
  "KEA-ORD-2088": {
    orderStatus: "delivered",
    item: "Coffee maker",
    deliveryStatus: "Customer reports the parcel arrived damaged",
    availableWorkflow: "Damage report can be handed to a support specialist",
    actionTaken: false,
  },
  "KEA-ORD-4490": {
    orderStatus: "processing",
    item: "Desk lamp",
    shippingLabelCreated: false,
    addressChangeEligible: true,
    actionTaken: false,
  },
  "KEA-ORD-5501": {
    orderStatus: "in transit · delayed",
    item: "Backpack",
    currentLocation: "Denver carrier hub",
    hoursSinceLastScan: 72,
    estimatedDeliveryInDays: null,
  },
  "KEA-ORD-6619": {
    orderStatus: "marked delivered",
    item: "Phone case",
    deliveryLocation: "Front desk at the address on file",
    deliveryScan: "Today at 11:12 local time",
    recipientConfirmed: false,
    actionTaken: false,
  },
  "KEA-ORD-7788": {
    orderStatus: "unknown",
    item: "Demo item",
    lookupFailed: true,
    errorCode: "ORDER_LOOKUP_TIMEOUT",
  },
};

export function runEcommerceDemoTool(prompt: string, orderId: EcommerceDemoOrderId) {
  const order = orderRecords[orderId];
  const normalized = prompt.toLowerCase();
  const intent = /refund|money back|reimburse/.test(normalized)
    ? "refund_status"
    : /damage|broken|crushed|wrong item/.test(normalized)
      ? "damaged_package"
      : /wrong address|change.*address|address.*wrong|delivery address/.test(normalized)
        ? "address_change"
        : /wrong location|wrong place|delivered.*not (?:received|there|here)|can't find.*package|cannot find.*package/.test(normalized)
          ? "possible_misdelivery"
          : /hasn't shipped|has not shipped|didn't ship|not shipped|tracking.*not|not moved|stalled/.test(normalized)
            ? "shipment_delay"
        : /how long|when.*arrive|delivery date|eta/.test(normalized)
          ? "delivery_estimate"
          : /track|where.*order|where.*package|shipment|tracking|location/.test(normalized)
            ? "order_tracking"
            : "order_lookup";
  const toolName = intent === "refund_status" ? "check_refund_status"
    : intent === "damaged_package" ? "check_damage_support_options"
      : intent === "address_change" ? "check_address_change_eligibility"
        : intent === "possible_misdelivery" ? "check_delivery_scan_and_handoff"
          : intent === "shipment_delay" ? "check_shipment_status"
        : intent === "delivery_estimate" ? "get_delivery_estimate"
          : "lookup_order_and_tracking";

  if (order.lookupFailed) {
    return {
      intent,
      toolCall: { name: toolName, status: "error", errorCode: order.errorCode, orderId },
      context: { message: "The order service timed out. Do not guess the order status or delivery date. Apologize, explain tracking is temporarily unavailable, and offer a human support handoff." },
    };
  }

  if (intent === "refund_status") {
    return {
      intent,
      toolCall: { name: toolName, status: "success", orderId },
      context: order.refundStatus
        ? { orderId, item: order.item, refundStatus: order.refundStatus, remainingBusinessDays: order.refundRemainingBusinessDays, refundMethod: order.refundMethod }
        : { orderId, item: order.item, refundStatus: "No refund is recorded for this order.", orderStatus: order.orderStatus },
    };
  }

  if (intent === "damaged_package") {
    return {
      intent,
      toolCall: { name: toolName, status: "success", orderId },
      context: {
        orderId,
        item: order.item,
        deliveryStatus: order.deliveryStatus ?? "No damage report is recorded for this order.",
        nextStep: order.deliveryStatus ? order.availableWorkflow : "Ask the customer to confirm which item was damaged, then offer a support handoff.",
        actionTaken: false,
        demoBoundary: "This playground does not create a real damage claim, return, or refund.",
      },
    };
  }

  if (intent === "address_change") {
    return {
      intent,
      toolCall: { name: toolName, status: "success", orderId },
      context: {
        orderId,
        item: order.item,
        orderStatus: order.orderStatus,
        eligible: order.addressChangeEligible ?? false,
        shippingLabelCreated: order.shippingLabelCreated ?? true,
        actionTaken: false,
        demoBoundary: "This playground checks eligibility only; it does not edit an address.",
      },
    };
  }

  if (intent === "possible_misdelivery") {
    return {
      intent,
      toolCall: { name: toolName, status: "success", orderId },
      context: {
        orderId,
        item: order.item,
        orderStatus: order.orderStatus,
        deliveryLocation: order.deliveryLocation ?? order.currentLocation,
        deliveryScan: order.deliveryScan ?? order.lastScan,
        recipientConfirmed: order.recipientConfirmed ?? false,
        nextStep: "Offer a human support handoff to investigate the delivery scan.",
        actionTaken: false,
      },
    };
  }

  if (intent === "shipment_delay") {
    return {
      intent,
      toolCall: { name: "check_shipment_status", status: "success", orderId },
      context: {
        orderId,
        item: order.item,
        orderStatus: order.orderStatus,
        currentLocation: order.currentLocation,
        hoursSinceLastScan: order.hoursSinceLastScan ?? null,
        trackingStatus: order.trackingStatus ?? "No shipment scan is available yet.",
        nextStep: order.hoursSinceLastScan ? "Offer a carrier/support handoff for the delayed shipment." : "Explain that no shipment label exists yet and offer support if the order is overdue.",
      },
    };
  }

  if (intent === "delivery_estimate") {
    return {
      intent,
      toolCall: { name: "get_delivery_estimate", status: "success", orderId },
      context: {
        orderId,
        item: order.item,
        orderStatus: order.orderStatus,
        estimatedDeliveryInDays: order.estimatedDeliveryInDays,
        currentLocation: order.currentLocation,
        lastScan: order.lastScan,
      },
    };
  }

  return {
    intent,
    toolCall: { name: toolName, status: "success", orderId },
    context: {
      orderId,
      item: order.item,
      orderStatus: order.orderStatus,
      currentLocation: order.currentLocation,
      lastScan: order.lastScan,
      trackingStatus: order.trackingStatus,
      hoursSinceLastScan: order.hoursSinceLastScan,
      estimatedDeliveryInDays: order.estimatedDeliveryInDays,
    },
  };
}

const demoCart = [
  { item: "USB-C charging cable", quantity: 2, unitPriceUsd: 9.99 },
  { item: "Travel mug", quantity: 1, unitPriceUsd: 18.5 },
];

export function lookupDemoShoppingAccount() {
  const cartTotalUsd = Math.round(demoCart.reduce((sum, line) => sum + line.unitPriceUsd * line.quantity, 0) * 100) / 100;
  return {
    intent: "shopping_account_lookup",
    toolCall: { name: "lookup_customer_cart_orders_and_shipments", status: "success", orderId: null, errorCode: undefined },
    context: {
      currency: "USD",
      cart: { items: demoCart, subtotalUsd: cartTotalUsd },
      orders: ecommerceDemoOrders.map(({ id }) => ({ orderId: id, ...orderRecords[id] })),
      actionsAvailable: "Read-only lookup. No checkout, order, refund, claim, or address change was performed.",
    },
  };
}
