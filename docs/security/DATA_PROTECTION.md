# Twiggy Genie — Data Protection & Privacy Policy (Engineering)

## Sensitive Data Classification
- **Credentials & Tokens:** Argon2id password hashes (`users.password_hash`), SHA-256 refresh-token hashes (`refresh_tokens.token_hash`), SHA-256 confirmation-ID hashes (`order_confirmations.confirmation_id_hash`). Raw tokens/passwords are never persisted or logged.
- **Personal Data:** User name, email, phone number, delivery addresses, dietary preferences, and allergen lists. Always scoped to the owning `user_id`.
- **AI Conversation Data:** `conversation_messages` persist user/assistant/tool records with secrets and raw `confirmationId` stripped via `SensitiveDataFilter` before storage.
- **Least Privilege:** Application connects as `twiggy_user`, never MySQL `root`. Secrets live strictly in gitignored `.env` / deployment secret managers.
- **Evaluation Isolation:** Evaluation runs create isolated `is_evaluation_user = true` records via `POST /api/eval/token` and must never touch production customer records.
