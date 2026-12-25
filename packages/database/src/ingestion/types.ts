export type SupportedCity =
  | "Bengaluru"
  | "Mumbai"
  | "Delhi"
  | "Hyderabad"
  | "Chennai"
  | "Pune";

export type VegTypeValue = "veg" | "egg" | "nonveg";

export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export interface OpenHoursNormalized {
  raw: string;
  open: string;
  close: string;
  closes_next_day: boolean;
}

export interface NormalizedRestaurant {
  id: string;
  name: string;
  city: SupportedCity;
  cuisine: string;
  description: string;
  latitude: number;
  longitude: number;
  rating: number;
  open_hours: OpenHoursNormalized;
  is_open: boolean;
  price_band: number;
}

export interface NormalizedDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegTypeValue;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface IntentProfile {
  diet: DietType;
  allergens: string[];
  city: SupportedCity;
  budget?: number;
  [key: string]: unknown;
}

export interface NormalizedIntent {
  id: number;
  profile: IntentProfile;
  request_text: string;
  expected_outcome: Record<string, unknown>;
}

export interface ValidationIssue {
  recordType: "restaurant" | "dish" | "intent";
  source: "json" | "csv";
  index: number;
  id: string | null;
  field: string;
  message: string;
}

export interface DuplicateRecord {
  recordType: "restaurant" | "dish" | "intent";
  id: string;
  indices: number[];
}

export interface ParseResult<T> {
  records: T[];
  totalInputRecords: number;
  errors: ValidationIssue[];
}

export interface FieldDiscrepancy {
  entity: "restaurant" | "dish";
  id: string;
  field: string;
  jsonValue: unknown;
  csvValue: unknown;
}

export interface EntityConsistencyResult {
  entity: "restaurant" | "dish";
  consistent: boolean;
  jsonCount: number;
  csvCount: number;
  missingInCsv: string[];
  missingInJson: string[];
  discrepancies: FieldDiscrepancy[];
}

export interface ConsistencyReport {
  consistent: boolean;
  restaurants: EntityConsistencyResult;
  dishes: EntityConsistencyResult;
}

export interface RelationshipValidationResult {
  valid: boolean;
  orphanDishes: Array<{ dishId: string; restaurantId: string }>;
  dishesPerRestaurant: {
    min: number;
    max: number;
    byRestaurant: Record<string, number>;
  };
  restaurantsByCity: Record<string, number>;
  missingCities: SupportedCity[];
}

export interface DatasetFileChecksums {
  restaurantsJson: string;
  restaurantsCsv: string;
  dishesJson: string;
  dishesCsv: string;
  intentsJson: string;
  readmeMd: string | null;
}

export interface IngestionReport {
  datasetVersion: string;
  sourceFiles: {
    restaurantsJson: string;
    restaurantsCsv: string;
    dishesJson: string;
    dishesCsv: string;
    intentsJson: string;
  };
  checksums: DatasetFileChecksums;
  counts: {
    restaurants: { total: number; valid: number; invalid: number; duplicates: number };
    dishes: { total: number; valid: number; invalid: number; duplicates: number };
    intents: { total: number; valid: number; invalid: number; duplicates: number };
  };
  validationErrors: ValidationIssue[];
  duplicates: {
    restaurants: DuplicateRecord[];
    dishes: DuplicateRecord[];
    intents: DuplicateRecord[];
  };
  relationships: RelationshipValidationResult;
  consistency: ConsistencyReport;
  statistics: {
    cities: Record<string, number>;
    cuisines: Record<string, number>;
    openRestaurants: number;
    closedRestaurants: number;
    vegTypes: Record<string, number>;
    jainFriendlyDishes: number;
    spiceLevels: Record<string, number>;
    allergens: string[];
    priceRange: { min: number; max: number };
    prepMinutesRange: { min: number; max: number };
    potentialPromptInjectionCount: number;
    potentialPromptInjectionRestaurantIds: string[];
  };
  status: "success" | "failed";
}
