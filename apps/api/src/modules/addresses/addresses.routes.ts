import type { FastifyPluginAsync } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import {
  createAddressController,
  deleteAddressController,
  getAddressController,
  listAddressesController,
  setDefaultAddressController,
  updateAddressController,
} from "./addresses.controller.js";

const addressSchema = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    userId: { type: "string", format: "uuid" },
    label: { type: "string", enum: ["HOME", "WORK", "OTHER"] },
    recipientName: { type: "string" },
    phoneNumber: { type: "string" },
    addressLine1: { type: "string" },
    addressLine2: { type: "string", nullable: true },
    landmark: { type: "string", nullable: true },
    city: { type: "string" },
    state: { type: "string" },
    postalCode: { type: "string" },
    country: { type: "string" },
    latitude: { type: "number", nullable: true },
    longitude: { type: "number", nullable: true },
    isDefault: { type: "boolean" },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
};

export const addressesRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post(
    "/api/addresses",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Addresses"],
        summary: "Create a delivery address for the authenticated user",
        security: [{ bearerAuth: [] }],
        response: {
          201: { type: "object", properties: { address: addressSchema } },
        },
      },
    },
    createAddressController,
  );

  fastify.get(
    "/api/addresses",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Addresses"],
        summary: "List all addresses belonging to the authenticated user",
        security: [{ bearerAuth: [] }],
        response: {
          200: {
            type: "object",
            properties: {
              addresses: { type: "array", items: addressSchema },
            },
          },
        },
      },
    },
    listAddressesController,
  );

  fastify.get(
    "/api/addresses/:id",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Addresses"],
        summary: "Get a single address owned by the authenticated user",
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", format: "uuid" } },
        },
        response: {
          200: { type: "object", properties: { address: addressSchema } },
        },
      },
    },
    getAddressController,
  );

  fastify.patch(
    "/api/addresses/:id",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Addresses"],
        summary: "Update an address owned by the authenticated user",
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", format: "uuid" } },
        },
        response: {
          200: { type: "object", properties: { address: addressSchema } },
        },
      },
    },
    updateAddressController,
  );

  fastify.delete(
    "/api/addresses/:id",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Addresses"],
        summary: "Delete an address owned by the authenticated user",
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", format: "uuid" } },
        },
        response: {
          200: {
            type: "object",
            properties: { success: { type: "boolean" } },
          },
        },
      },
    },
    deleteAddressController,
  );

  fastify.patch(
    "/api/addresses/:id/default",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Addresses"],
        summary: "Set an address as the authenticated user's single default address",
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", format: "uuid" } },
        },
        response: {
          200: { type: "object", properties: { address: addressSchema } },
        },
      },
    },
    setDefaultAddressController,
  );
};
