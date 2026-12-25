import { NotFoundError } from "../../shared/errors/app-error.js";
import { toSafeProfile } from "../auth/auth.service.js";
import type { SafeProfile } from "../auth/auth.types.js";
import type { ProfileRepository } from "./profile.repository.js";
import type { UpdateProfileInput } from "./profile.schemas.js";

export class ProfileService {
  constructor(private readonly profileRepository: ProfileRepository) {}

  async getProfile(userId: string): Promise<SafeProfile> {
    const profile = await this.profileRepository.findByUserId(userId);
    if (!profile) {
      throw new NotFoundError("User profile not found");
    }
    return toSafeProfile(profile);
  }

  async updateProfile(
    userId: string,
    input: UpdateProfileInput,
  ): Promise<SafeProfile> {
    const existing = await this.profileRepository.findByUserId(userId);
    if (!existing) {
      throw new NotFoundError("User profile not found");
    }
    const updated = await this.profileRepository.upsertByUserId(userId, input);
    return toSafeProfile(updated);
  }
}
