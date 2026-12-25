import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import {
  createDatabaseClient,
  disconnectDatabase,
  type PrismaClient,
} from "@twiggy-genie/database";

export interface PrismaPluginOptions {
  prisma?: PrismaClient | null;
}

const prismaPluginImpl: FastifyPluginAsync<PrismaPluginOptions> = async (
  fastify,
  options,
) => {
  if (options.prisma !== undefined) {
    fastify.decorate("prisma", options.prisma);
    return;
  }

  const client = createDatabaseClient(fastify.appConfig.databaseUrl);
  await client.$connect();
  fastify.decorate("prisma", client);

  fastify.addHook("onClose", async () => {
    await disconnectDatabase(client);
  });
};

export const prismaPlugin = fp(prismaPluginImpl, { name: "prisma-plugin" });
