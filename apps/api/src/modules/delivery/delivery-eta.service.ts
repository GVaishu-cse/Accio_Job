import type { Coordinates, DeliveryEtaEstimate } from "./delivery.types.js";
import { calculateHaversineDistanceKm } from "./distance-calculator.js";

export interface DeliveryEtaConfig {
  averageSpeedKmh: number;
  roadFactor: number;
}

/**
 * Computes a clearly labelled simulated delivery ETA combining dish preparation
 * time with Haversine straight-line distance adjusted by a configurable road factor.
 * Returns `null` when required coordinates or prep time are missing.
 */
export function estimateDeliveryEta(params: {
  restaurantCoords: Coordinates | null;
  deliveryCoords: Coordinates | null;
  prepMinutes: number | null;
  config: DeliveryEtaConfig;
}): DeliveryEtaEstimate | null {
  const { restaurantCoords, deliveryCoords, prepMinutes, config } = params;

  if (
    !restaurantCoords ||
    !deliveryCoords ||
    prepMinutes === null ||
    !Number.isFinite(prepMinutes) ||
    prepMinutes <= 0
  ) {
    return null;
  }

  if (config.averageSpeedKmh <= 0 || config.roadFactor <= 0) {
    return null;
  }

  const straightLineDistanceKm = calculateHaversineDistanceKm(
    restaurantCoords,
    deliveryCoords,
  );
  const estimatedRoadKm = straightLineDistanceKm * config.roadFactor;
  const travelMinutes = Math.max(
    1,
    Math.ceil((estimatedRoadKm / config.averageSpeedKmh) * 60),
  );
  const normalizedPrep = Math.ceil(prepMinutes);

  return {
    estimatedDeliveryMinutes: normalizedPrep + travelMinutes,
    prepMinutes: normalizedPrep,
    travelMinutes,
    straightLineDistanceKm: Math.round(straightLineDistanceKm * 100) / 100,
    method: "haversine_with_prep_time",
    isSimulated: true,
    assumptions: {
      averageSpeedKmh: config.averageSpeedKmh,
      roadFactor: config.roadFactor,
    },
  };
}
