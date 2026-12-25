import { randomUUID } from "node:crypto";
import { Diet } from "@twiggy-genie/database";
import type {
  AddressesRepository,
  AddressEntity,
} from "../../src/modules/addresses/addresses.repository.js";
import type {
  CreateAddressInput,
  UpdateAddressInput,
} from "../../src/modules/addresses/addresses.schemas.js";
import type {
  AuthRepository,
  CreateRefreshTokenInput,
  CreateUserWithProfileInput,
} from "../../src/modules/auth/auth.repository.js";
import type {
  ProfileEntity,
  RefreshTokenEntity,
  UserEntity,
  UserWithProfileEntity,
} from "../../src/modules/auth/auth.types.js";
import type { ProfileRepository } from "../../src/modules/profile/profile.repository.js";
import type { UpdateProfileInput } from "../../src/modules/profile/profile.schemas.js";

/**
 * Faithful in-memory transactional repositories for HTTP + security unit tests.
 * Used exclusively by `tests/unit/`; real MySQL integration tests live in
 * `tests/integration/api-mysql.test.ts`.
 */
export class InMemoryDatabase {
  public readonly users = new Map<string, UserEntity>();
  public readonly profilesByUserId = new Map<string, ProfileEntity>();
  public readonly refreshTokensByHash = new Map<string, RefreshTokenEntity>();
  public readonly addresses = new Map<string, AddressEntity>();

  createAuthRepository(): AuthRepository {
    const withProfile = (user: UserEntity): UserWithProfileEntity => ({
      ...user,
      profile: this.profilesByUserId.get(user.id) ?? null,
    });

    return {
      findUserByEmail: async (email) => {
        for (const user of this.users.values()) {
          if (user.email === email) return withProfile(user);
        }
        return null;
      },
      findUserById: async (id) => {
        return this.users.get(id) ?? null;
      },
      findUserWithProfileById: async (id) => {
        const user = this.users.get(id);
        return user ? withProfile(user) : null;
      },
      createUserWithProfile: async (input: CreateUserWithProfileInput) => {
        for (const existing of this.users.values()) {
          if (existing.email === input.email) {
            throw new Error("Unique constraint failed on email");
          }
        }
        const now = new Date();
        const user: UserEntity = {
          id: randomUUID(),
          email: input.email,
          passwordHash: input.passwordHash,
          fullName: input.fullName,
          phoneNumber: input.phoneNumber ?? null,
          role: input.role ?? "USER",
          isActive: true,
          emailVerified: input.emailVerified ?? false,
          isEvaluationUser: input.isEvaluationUser ?? false,
          lastLoginAt: null,
          createdAt: now,
          updatedAt: now,
        };
        const p = input.profile ?? {};
        const profile: ProfileEntity = {
          id: randomUUID(),
          userId: user.id,
          diet: p.diet ?? Diet.VEG,
          allergens: p.allergens ? [...p.allergens] : [],
          preferredCity: p.preferredCity ?? null,
          budget: p.budget ?? null,
          spicePreference: p.spicePreference ?? null,
          createdAt: now,
          updatedAt: now,
        };
        this.users.set(user.id, user);
        this.profilesByUserId.set(user.id, profile);
        return withProfile(user);
      },
      updateLastLogin: async (userId, when) => {
        const user = this.users.get(userId);
        if (!user) throw new Error("User not found");
        user.lastLoginAt = when;
        user.updatedAt = when;
        return withProfile(user);
      },
      createRefreshToken: async (input: CreateRefreshTokenInput) => {
        const entity: RefreshTokenEntity = {
          id: randomUUID(),
          userId: input.userId,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
          revokedAt: null,
          replacedByTokenHash: null,
          createdAt: new Date(),
          userAgent: input.userAgent ?? null,
          ipAddress: input.ipAddress ?? null,
        };
        this.refreshTokensByHash.set(entity.tokenHash, entity);
        return entity;
      },
      findRefreshTokenByHash: async (tokenHash) => {
        return this.refreshTokensByHash.get(tokenHash) ?? null;
      },
      rotateRefreshTokenAtomic: async ({ oldTokenHash, newToken, now }) => {
        const existing = this.refreshTokensByHash.get(oldTokenHash);
        if (!existing) return "not_found";
        if (existing.revokedAt !== null) {
          for (const t of this.refreshTokensByHash.values()) {
            if (t.userId === existing.userId && t.revokedAt === null) {
              t.revokedAt = now;
            }
          }
          return "reused";
        }
        if (existing.expiresAt <= now) {
          existing.revokedAt = now;
          return "expired";
        }
        existing.revokedAt = now;
        existing.replacedByTokenHash = newToken.tokenHash;
        this.refreshTokensByHash.set(newToken.tokenHash, {
          id: randomUUID(),
          userId: newToken.userId,
          tokenHash: newToken.tokenHash,
          expiresAt: newToken.expiresAt,
          revokedAt: null,
          replacedByTokenHash: null,
          createdAt: now,
          userAgent: newToken.userAgent ?? null,
          ipAddress: newToken.ipAddress ?? null,
        });
        return "rotated";
      },
      revokeRefreshTokenByHash: async (tokenHash, now) => {
        const existing = this.refreshTokensByHash.get(tokenHash);
        if (!existing || existing.revokedAt !== null) return false;
        existing.revokedAt = now;
        return true;
      },
      revokeAllUserRefreshTokens: async (userId, now) => {
        let count = 0;
        for (const t of this.refreshTokensByHash.values()) {
          if (t.userId === userId && t.revokedAt === null) {
            t.revokedAt = now;
            count += 1;
          }
        }
        return count;
      },
    };
  }

  createProfileRepository(): ProfileRepository {
    return {
      findByUserId: async (userId) => {
        const p = this.profilesByUserId.get(userId);
        return p ? { ...p, allergens: [...p.allergens] } : null;
      },
      upsertByUserId: async (userId, data: UpdateProfileInput) => {
        const existing = this.profilesByUserId.get(userId);
        if (!existing) throw new Error("Profile not found");
        if (data.diet !== undefined) existing.diet = data.diet;
        if (data.allergens !== undefined) existing.allergens = [...data.allergens];
        if (data.preferredCity !== undefined) {
          existing.preferredCity = data.preferredCity;
        }
        if (data.budget !== undefined) existing.budget = data.budget;
        if (data.spicePreference !== undefined) {
          existing.spicePreference = data.spicePreference;
        }
        existing.updatedAt = new Date();
        return { ...existing, allergens: [...existing.allergens] };
      },
    };
  }

  createAddressesRepository(): AddressesRepository {
    return {
      listByUserId: async (userId) => {
        return [...this.addresses.values()]
          .filter((a) => a.userId === userId)
          .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.createdAt.getTime() - a.createdAt.getTime());
      },
      findByIdAndUserId: async (id, userId) => {
        const a = this.addresses.get(id);
        return a && a.userId === userId ? { ...a } : null;
      },
      createForUser: async (userId, input: CreateAddressInput) => {
        const existing = [...this.addresses.values()].filter(
          (a) => a.userId === userId,
        );
        const shouldBeDefault = input.isDefault === true || existing.length === 0;
        if (shouldBeDefault) {
          for (const a of existing) a.isDefault = false;
        }
        const now = new Date();
        const address: AddressEntity = {
          id: randomUUID(),
          userId,
          label: input.label,
          recipientName: input.recipientName,
          phoneNumber: input.phoneNumber,
          addressLine1: input.addressLine1,
          addressLine2: input.addressLine2 ?? null,
          landmark: input.landmark ?? null,
          city: input.city,
          state: input.state,
          postalCode: input.postalCode,
          country: input.country,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          isDefault: shouldBeDefault,
          createdAt: now,
          updatedAt: now,
        };
        this.addresses.set(address.id, address);
        return { ...address };
      },
      updateForUser: async (id, userId, input: UpdateAddressInput) => {
        const existing = this.addresses.get(id);
        if (!existing || existing.userId !== userId) return null;
        if (input.isDefault === true) {
          for (const a of this.addresses.values()) {
            if (a.userId === userId && a.id !== id) a.isDefault = false;
          }
        }
        Object.assign(existing, {
          ...(input.label !== undefined ? { label: input.label } : {}),
          ...(input.recipientName !== undefined
            ? { recipientName: input.recipientName }
            : {}),
          ...(input.phoneNumber !== undefined
            ? { phoneNumber: input.phoneNumber }
            : {}),
          ...(input.addressLine1 !== undefined
            ? { addressLine1: input.addressLine1 }
            : {}),
          ...(input.addressLine2 !== undefined
            ? { addressLine2: input.addressLine2 }
            : {}),
          ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
          ...(input.state !== undefined ? { state: input.state } : {}),
          ...(input.postalCode !== undefined
            ? { postalCode: input.postalCode }
            : {}),
          ...(input.country !== undefined ? { country: input.country } : {}),
          ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
          ...(input.longitude !== undefined
            ? { longitude: input.longitude }
            : {}),
          ...(input.isDefault !== undefined
            ? { isDefault: input.isDefault }
            : {}),
          updatedAt: new Date(),
        });
        return { ...existing };
      },
      deleteForUser: async (id, userId) => {
        const existing = this.addresses.get(id);
        if (!existing || existing.userId !== userId) return false;
        this.addresses.delete(id);
        if (existing.isDefault) {
          const remaining = [...this.addresses.values()]
            .filter((a) => a.userId === userId)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          if (remaining[0]) remaining[0].isDefault = true;
        }
        return true;
      },
      setDefaultForUser: async (id, userId) => {
        const existing = this.addresses.get(id);
        if (!existing || existing.userId !== userId) return null;
        for (const a of this.addresses.values()) {
          if (a.userId === userId) {
            a.isDefault = a.id === id;
          }
        }
        existing.updatedAt = new Date();
        return { ...existing };
      },
    };
  }
}

export const TEST_ENV_OVERRIDES = {
  NODE_ENV: "test",
  JWT_ACCESS_SECRET: "test-access-secret-minimum-32-characters-long-alpha!",
  JWT_REFRESH_SECRET: "test-refresh-secret-minimum-32-characters-long-beta!",
  JWT_ACCESS_EXPIRES_IN: "15m",
  JWT_REFRESH_EXPIRES_IN: "7d",
  JWT_ISSUER: "twiggy-genie-test",
  JWT_AUDIENCE: "twiggy-genie-api-test",
  CORS_ALLOWED_ORIGINS: "http://localhost:3000",
  ENABLE_SWAGGER: "true",
  AUTH_RATE_LIMIT_MAX: "100",
  REFRESH_RATE_LIMIT_MAX: "100",
  EVAL_RATE_LIMIT_MAX: "100",
  RATE_LIMIT_MAX: "500",
};
