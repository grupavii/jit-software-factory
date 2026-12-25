package eu.grupavii.jitfactory

import eu.grupavii.jitfactory.jit.SettlementExceptionWorkbench
import eu.grupavii.jitfactory.primitives.DomainErrorCode
import eu.grupavii.jitfactory.primitives.DomainResult
import eu.grupavii.jitfactory.primitives.IdempotentLedgerService
import eu.grupavii.jitfactory.primitives.Money
import eu.grupavii.jitfactory.primitives.PaymentSafeguardsProperties
import eu.grupavii.jitfactory.primitives.PostLedgerEntryCommand
import eu.grupavii.jitfactory.primitives.ReasonCode
import eu.grupavii.jitfactory.primitives.SettlementStatus
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class PrimitivesPokaYokeTest {
    private val ledger = IdempotentLedgerService(PaymentSafeguardsProperties())
    private val workbench = SettlementExceptionWorkbench(ledger)

    @Test
    fun `Money rejects negative values and cross-currency addition`() {
        val negative = Money.of("-5.00", "EUR")
        assertThat(negative).isInstanceOf(DomainResult.Failure::class.java)

        val eur = (Money.of("120.50", "EUR") as DomainResult.Success).value
        val usd = (Money.of("10.00", "USD") as DomainResult.Success).value
        val mismatch = eur + usd
        assertThat(mismatch).isInstanceOf(DomainResult.Failure::class.java)
        assertThat((mismatch as DomainResult.Failure).code).isEqualTo(DomainErrorCode.CURRENCY_MISMATCH)
    }

    @Test
    fun `IdempotentLedger replays identical writes, blocks payload conflicts, and masks PII`() {
        val amount = (Money.of("250.00", "EUR") as DomainResult.Success).value
        val cmd = PostLedgerEntryCommand(
            idempotencyKey = "settle-jvm-0001",
            accountId = "PL61109010140000071219812874",
            amount = amount,
            reasonCode = ReasonCode.SETTLEMENT,
            status = SettlementStatus.HELD_FOR_REVIEW,
        )

        val first = ledger.postEntry(cmd) as DomainResult.Success
        assertThat(first.value.replayed).isFalse()

        val replay = ledger.postEntry(cmd) as DomainResult.Success
        assertThat(replay.value.replayed).isTrue()
        assertThat(replay.value.entry.entryId).isEqualTo(first.value.entry.entryId)

        val conflict = ledger.postEntry(
            cmd.copy(amount = (Money.of("999.00", "EUR") as DomainResult.Success).value),
        )
        assertThat(conflict).isInstanceOf(DomainResult.Failure::class.java)
        assertThat((conflict as DomainResult.Failure).code).isEqualTo(DomainErrorCode.IDEMPOTENCY_CONFLICT)

        val heldBuckets = workbench.summarizeHeldExceptions()
        assertThat(heldBuckets).hasSize(1)
        assertThat(heldBuckets.first().items.first().accountMasked).isEqualTo("****2874")

        val release = workbench.releaseHeldException(first.value.entry.entryId, "OPS-901") as DomainResult.Success
        assertThat(release.value.replayed).isFalse()
    }
}
