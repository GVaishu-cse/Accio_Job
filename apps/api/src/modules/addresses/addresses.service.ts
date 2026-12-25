import { BadRequestError, NotFoundError } from "../../shared/errors/app-error.js";
import { isValidPostalCode } from "../../shared/utils/validation.js";
import type {
  AddressEntity,
  AddressesRepository,
  SafeAddress,
} from "./addresses.repository.js";
import type {
  CreateAddressInput,
  UpdateAddressInput,
} from "./addresses.schemas.js";

function toSafeAddress(address: AddressEntity): SafeAddress {
  return {
    id: address.id,
    userId: address.userId,
    label: address.label,
    recipientName: address.recipientName,
    phoneNumber: address.phoneNumber,
    addressLine1: address.addressLine1,
    addressLine2: address.addressLine2,
    landmark: address.landmark,
    city: address.city,
    state: address.state,
    postalCode: address.postalCode,
    country: address.country,
    latitude: address.latitude,
    longitude: address.longitude,
    isDefault: address.isDefault,
    createdAt: address.createdAt.toISOString(),
    updatedAt: address.updatedAt.toISOString(),
  };
}

export class AddressesService {
  constructor(private readonly addressesRepository: AddressesRepository) {}

  async listAddresses(userId: string): Promise<SafeAddress[]> {
    const items = await this.addressesRepository.listByUserId(userId);
    return items.map(toSafeAddress);
  }

  async getAddress(id: string, userId: string): Promise<SafeAddress> {
    const address = await this.addressesRepository.findByIdAndUserId(id, userId);
    if (!address) {
      throw new NotFoundError("Address not found");
    }
    return toSafeAddress(address);
  }

  async createAddress(
    userId: string,
    input: CreateAddressInput,
  ): Promise<SafeAddress> {
    const created = await this.addressesRepository.createForUser(userId, input);
    return toSafeAddress(created);
  }

  async updateAddress(
    id: string,
    userId: string,
    input: UpdateAddressInput,
  ): Promise<SafeAddress> {
    const existing = await this.addressesRepository.findByIdAndUserId(id, userId);
    if (!existing) {
      throw new NotFoundError("Address not found");
    }

    const effectiveCountry = input.country ?? existing.country;
    const effectivePostal = input.postalCode ?? existing.postalCode;
    if (!isValidPostalCode(effectivePostal, effectiveCountry)) {
      throw new BadRequestError("Invalid postal code for country");
    }

    const effectiveLat =
      input.latitude !== undefined ? input.latitude : existing.latitude;
    const effectiveLng =
      input.longitude !== undefined ? input.longitude : existing.longitude;
    if ((effectiveLat === null) !== (effectiveLng === null)) {
      throw new BadRequestError(
        "Both latitude and longitude must be provided together",
      );
    }

    const updated = await this.addressesRepository.updateForUser(
      id,
      userId,
      input,
    );
    if (!updated) {
      throw new NotFoundError("Address not found");
    }
    return toSafeAddress(updated);
  }

  async deleteAddress(id: string, userId: string): Promise<{ success: true }> {
    const deleted = await this.addressesRepository.deleteForUser(id, userId);
    if (!deleted) {
      throw new NotFoundError("Address not found");
    }
    return { success: true };
  }

  async setDefaultAddress(id: string, userId: string): Promise<SafeAddress> {
    const updated = await this.addressesRepository.setDefaultForUser(id, userId);
    if (!updated) {
      throw new NotFoundError("Address not found");
    }
    return toSafeAddress(updated);
  }
}
