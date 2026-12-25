import { randomBytes, randomUUID } from "node:crypto";
import type { AuthRepository } from "../auth/auth.repository.js";
import type { PasswordService } from "../auth/password.service.js";
import type { TokenService } from "../auth/token.service.js";
import type { EvalTokenRequestInput } from "./evaluation.schemas.js";

/**
 * Issues isolated Bearer access tokens for automated evaluation runs.
 * Each invocation creates a brand-new evaluation user and profile flagged with
 * `isEvaluationUser = true`, guaranteeing zero shared carts, addresses, orders,
 * or sessions across evaluation runs or with normal users.
 */
export class EvaluationService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
  ) {}

  async issueEvaluationToken(
    input: EvalTokenRequestInput,
  ): Promise<{ token: string }> {
    const nonce = randomUUID();
    const unguessablePassword = randomBytes(32).toString("base64url");
    const passwordHash = await this.passwordService.hash(unguessablePassword);

    const evalUser = await this.authRepository.createUserWithProfile({
      email: `eval+${nonce}@eval.twiggy.local`,
      passwordHash,
      fullName: `Evaluation User ${nonce.slice(0, 8)}`,
      phoneNumber: null,
      role: "USER",
      emailVerified: true,
      isEvaluationUser: true,
      profile: {
        diet: input.diet,
        allergens: input.allergens,
        preferredCity: input.city,
        budget: input.budget ?? null,
        spicePreference: null,
      },
    });

    const access = await this.tokenService.signAccessToken({
      userId: evalUser.id,
      role: evalUser.role,
      isEvaluationUser: true,
    });

    return { token: access.token };
  }
}
