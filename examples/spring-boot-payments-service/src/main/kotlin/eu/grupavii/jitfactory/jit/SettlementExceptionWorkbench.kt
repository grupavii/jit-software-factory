package eu.grupavii.jitfactory.jit

import eu.grupavii.jitfactory.primitives.DomainErrorCode
import eu.grupavii.jitfactory.primitives.DomainResult
import eu.grupavii.jitfactory.primitives.IdempotentLedgerService
import eu.grupavii.jitfactory.primitives.MaskedSettlementView
import eu.grupavii.jitfactory.primitives.Money
import eu.grupavii.jitfactory.primitives.PostLedgerEntryCommand
import eu.grupavii.jitfactory.primitives.PostLedgerOutcome
import eu.grupavii.jitfactory.primitives.ReasonCode
import eu.grupavii.jitfactory.primitives.SettlementStatus
import org.springframework.stereotype.Service
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

data class HeldCurrencyBucket(
    val currency: String,
    val count: Int,
    val total: Money,
    val items: List<MaskedSettlementView>,
)

/**
 * Just-in-Time Surface (Trail / Outpost):
 * Tactical operational workbench assembled strictly over IdempotentLedgerService.
 */
@Service
class SettlementExceptionWorkbench(
    private val ledger: IdempotentLedgerService,
) {
    fun summarizeHeldExceptions(): List<HeldCurrencyBucket> {
        val held = ledger.listMaskedSettlements(SettlementStatus.HELD_FOR_REVIEW)
        return held
            .groupBy { it.amount.currency.currencyCode }
            .map { (currency, rows) ->
                var runningTotal = rows.first().amount
                for (row in rows.drop(1)) {
                    val added = runningTotal + row.amount
                    if (added is DomainResult.Success) {
                        runningTotal = added.value
                    }
                }
                HeldCurrencyBucket(
                    currency = currency,
                    count = rows.size,
                    total = runningTotal,
                    items = rows,
                )
            }
    }

    fun releaseHeldException(heldEntryId: String, ticketId: String): DomainResult<PostLedgerOutcome> {
        val held = ledger
            .listMaskedSettlements(SettlementStatus.HELD_FOR_REVIEW)
            .firstOrNull { it.entryId == heldEntryId }
            ?: return DomainResult.Failure(
                code = DomainErrorCode.ENTRY_NOT_FOUND,
                message = "No HELD_FOR_REVIEW settlement found for entryId '$heldEntryId'.",
            )

        return ledger.postEntry(
            PostLedgerEntryCommand(
                idempotencyKey = "release-$ticketId-${held.entryId}",
                accountId = held.accountMasked,
                amount = held.amount,
                reasonCode = ReasonCode.EXCEPTION_RELEASE,
                status = SettlementStatus.POSTED,
            ),
        )
    }
}

@RestController
@RequestMapping("/jit/exceptions")
class SettlementExceptionController(
    private val workbench: SettlementExceptionWorkbench,
) {
    @GetMapping("/held")
    fun listHeld(): List<HeldCurrencyBucket> = workbench.summarizeHeldExceptions()
}
