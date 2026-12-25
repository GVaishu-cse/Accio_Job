export const SUPPORTED_CITIES = [
  "Bengaluru",
  "Chennai",
  "Delhi",
  "Hyderabad",
  "Mumbai",
  "Pune",
] as const;

export const SUPPORTED_CUISINES = [
  "Biryani",
  "Chinese",
  "Desserts",
  "Healthy",
  "North Indian",
  "Seafood",
  "South Indian",
  "Street Food",
] as const;

export const KNOWN_ALLERGENS = [
  { id: "dairy", label: "Dairy" },
  { id: "egg", label: "Egg" },
  { id: "gluten", label: "Gluten" },
  { id: "peanut", label: "Peanut" },
  { id: "shellfish", label: "Shellfish" },
  { id: "soy", label: "Soy" },
  { id: "tree_nut", label: "Tree Nut" },
] as const;

export const DIET_OPTIONS = [
  {
    value: "VEG",
    label: "Vegetarian",
    description: "Plant-based and dairy dishes only. Excludes egg and meat.",
  },
  {
    value: "JAIN",
    label: "Jain",
    description: "Strict vegetarian dishes explicitly marked Jain-friendly.",
  },
  {
    value: "EGGETARIAN",
    label: "Eggetarian",
    description: "Vegetarian and egg dishes. Excludes meat and seafood.",
  },
  {
    value: "NONVEG",
    label: "Non-Vegetarian",
    description: "All dish types allowed, filtered by any allergen exclusions.",
  },
] as const;

export const SPICE_LABELS: Record<number, string> = {
  0: "No spice",
  1: "Mild",
  2: "Gentle",
  3: "Medium",
  4: "Spicy",
  5: "Fiery",
};

export const HIGH_VALUE_THRESHOLD_LABEL = "₹2,000.00";
