package eu.grupavii.jitfactory.primitives

import org.springframework.stereotype.Service
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

enum class ReasonCode { SETTLEMENT, FEE_ADJUSTMENT, EXCEPTION_RELEASE }

enum class SettlementStatus { POSTED, HELD_FOR_REVIEW, REVERSED }

data class PostLedgerEntryCommand(
    val idempotencyKey: String,
    val accountId: String,
    val amount: Money,
    val reasonCode: ReasonCode,
    val status: SettlementStatus = SettlementStatus.POSTED,
)

data class LedgerEntry(
    val entryId: String,
    val idempotencyKey: String,
    val accountId: String,
    val amount: Money,
    val reasonCode: ReasonCode,
    val status: SettlementStatus,
    val recordedAt: Instant,
)

data class MaskedSettlementView(
    val entryId: String,
    val accountMasked: String,
    val amount: Money,
    val status: SettlementStatus,
    val recordedAt: Instant,
)

data class PostLedgerOutcome(
    val entry: LedgerEntry,
    val replayed: Boolean,
)

/**
 * Durable Primitive: append-only idempotent settlement ledger with a masked
 * read-only view for Just-in-Time surfaces.
 */
@Service
class IdempotentLedgerService(
    private val safeguards: PaymentSafeguardsProperties,
) {
    private val byKey = ConcurrentHashMap<String, LedgerEntry>()
    private val byId = ConcurrentHashMap<String, LedgerEntry>()

    fun postEntry(command: PostLedgerEntryCommand): DomainResult<PostLedgerOutcome> {
        if (!safeguards.piiMaskingEnabled) {
            return DomainResult.Failure(
                code = DomainErrorCode.SAFEGUARD_VIOLATION,
                message = "Refusing ledger write while payments.safeguards.pii-masking-enabled is false.",
            )
        }
        if (command.idempotencyKey.trim().length < 8) {
            return DomainResult.Failure(
                code = DomainErrorCode.INVALID_IDEMPOTENCY_KEY,
                message = "Idempotency key must be at least 8 characters.",
            )
        }

        val existing = byKey[command.idempotencyKey]
        if (existing != null) {
            val samePayload =
                existing.accountId == command.accountId &&
                    existing.amount == command.amount.normalized() &&
                    existing.reasonCode == command.reasonCode
            if (!samePayload) {
                return DomainResult.Failure(
                    code = DomainErrorCode.IDEMPOTENCY_CONFLICT,
                    message = "Idempotency key '${command.idempotencyKey}' reused with a conflicting payload.",
                )
            }
            return DomainResult.Success(PostLedgerOutcome(entry = existing, replayed = true))
        }

        val created = LedgerEntry(
            entryId = UUID.randomUUID().toString(),
            idempotencyKey = command.idempotencyKey,
            accountId = command.accountId,
            amount = command.amount.normalized(),
            reasonCode = command.reasonCode,
            status = command.status,
            recordedAt = Instant.now(),
        )
        byKey[created.idempotencyKey] = created
        byId[created.entryId] = created
        return DomainResult.Success(PostLedgerOutcome(entry = created, replayed = false))
    }

    fun listMaskedSettlements(statusFilter: SettlementStatus? = null): List<MaskedSettlementView> =
        byId.values
            .filter { statusFilter == null || it.status == statusFilter }
            .map {
                MaskedSettlementView(
                    entryId = it.entryId,
                    accountMasked = maskAccountId(it.accountId),
                    amount = it.amount,
                    status = it.status,
                    recordedAt = it.recordedAt,
                )
            }

    fun clearForTest() {
        byKey.clear()
        byId.clear()
    }

    companion object {
        fun maskAccountId(accountId: String): String =
            "****${accountId.takeLast(4).padStart(4, '0')}"
    }
}
