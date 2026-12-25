export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface DeliveryEtaEstimate {
  estimatedDeliveryMinutes: number;
  prepMinutes: number;
  travelMinutes: number;
  straightLineDistanceKm: number;
  method: "haversine_with_prep_time";
  isSimulated: true;
  assumptions: {
    averageSpeedKmh: number;
    roadFactor: number;
  };
}
