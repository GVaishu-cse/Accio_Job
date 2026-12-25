import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DeliveryProgressVisual } from "@/components/orders/delivery-progress-visual";
import { OrderStatusTimeline } from "@/components/orders/order-status-timeline";

describe("Phase 10 order tracking components", () => {
  it("clearly labels simulated progress across active delivery statuses", () => {
    render(<DeliveryProgressVisual status="OUT_FOR_DELIVERY" isSimulated />);
    expect(screen.getByText("Order is out for delivery")).toBeInTheDocument();
    expect(screen.getByText("Simulated progress")).toBeInTheDocument();
    expect(screen.getByText(/no live courier GPS coordinates/i)).toBeInTheDocument();
  });

  it("renders delivered and cancelled terminal visuals properly", () => {
    const { rerender } = render(<DeliveryProgressVisual status="DELIVERED" isSimulated />);
    expect(screen.getByText("Delivered — enjoy your meal")).toBeInTheDocument();

    rerender(<DeliveryProgressVisual status="CANCELLED" isSimulated />);
    expect(screen.getByText("Order cancelled")).toBeInTheDocument();
    expect(screen.getByText(/No further preparation or delivery steps/i)).toBeInTheDocument();
  });

  it("renders timeline stages with timestamps, upcoming labels, and cancellation reason", () => {
    render(
      <OrderStatusTimeline
        timeline={[
          {
            status: "PLACED",
            timestamp: "2026-12-25T10:00:00.000Z",
            completed: true,
            current: false,
            description: "Order placed after user confirmation.",
          },
          {
            status: "ACCEPTED",
            timestamp: "2026-12-25T10:01:00.000Z",
            completed: true,
            current: true,
            description: "Restaurant accepted the order.",
          },
          {
            status: "PREPARING",
            timestamp: null,
            completed: false,
            current: false,
            description: "Restaurant is preparing your food.",
          },
        ]}
        cancellation={{
          reason: "Changed mind",
          cancelledAt: "2026-12-25T10:02:00.000Z",
        }}
      />,
    );

    expect(screen.getByText("Order placed")).toBeInTheDocument();
    expect(screen.getByText("Restaurant accepted")).toBeInTheDocument();
    expect(screen.getByText("Upcoming")).toBeInTheDocument();
    expect(screen.getByText(/Reason: Changed mind/i)).toBeInTheDocument();
  });
});
