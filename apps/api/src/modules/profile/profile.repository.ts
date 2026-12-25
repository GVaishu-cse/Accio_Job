import {
  type Diet,
  Prisma,
  type PrismaClient,
} from "@twiggy-genie/database";
import {
  decimalToNumber,
  toAllergenArray,
} from "../../shared/utils/validation.js";
import type { ProfileEntity } from "../auth/auth.types.js";
import type { UpdateProfileInput } from "./profile.schemas.js";

export interface ProfileRepository {
  findByUserId(userId: string): Promise<ProfileEntity | null>;
  upsertByUserId(
    userId: string,
    data: UpdateProfileInput,
  ): Promise<ProfileEntity>;
}

function mapProfile(row: {
  id: string;
  userId: string;
  diet: Diet;
  allergens: Prisma.JsonValue;
  preferredCity: string | null;
  budget: Prisma.Decimal | null;
  spicePreference: number | null;
  createdAt: Date;
  updatedAt: Date;
}): ProfileEntity {
  return {
    id: row.id,
    userId: row.userId,
    diet: row.diet,
    allergens: toAllergenArray(row.allergens),
    preferredCity: row.preferredCity,
    budget: decimalToNumber(row.budget),
    spicePreference: row.spicePreference,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaProfileRepository implements ProfileRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByUserId(userId: string): Promise<ProfileEntity | null> {
    const row = await this.prisma.userProfile.findUnique({
      where: { userId },
    });
    return row ? mapProfile(row) : null;
  }

  async upsertByUserId(
    userId: string,
    data: UpdateProfileInput,
  ): Promise<ProfileEntity> {
    const updateData: Prisma.UserProfileUpdateInput = {};
    if (data.diet !== undefined) updateData.diet = data.diet;
    if (data.allergens !== undefined) updateData.allergens = data.allergens;
    if (data.preferredCity !== undefined) {
      updateData.preferredCity = data.preferredCity;
    }
    if (data.budget !== undefined) {
      updateData.budget =
        data.budget === null ? null : new Prisma.Decimal(data.budget.toFixed(2));
    }
    if (data.spicePreference !== undefined) {
      updateData.spicePreference = data.spicePreference;
    }

    const row = await this.prisma.userProfile.update({
      where: { userId },
      data: updateData,
    });
    return mapProfile(row);
  }
}
