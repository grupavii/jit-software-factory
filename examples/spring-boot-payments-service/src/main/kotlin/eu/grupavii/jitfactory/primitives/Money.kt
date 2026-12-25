package eu.grupavii.jitfactory.primitives

import java.math.BigDecimal
import java.math.RoundingMode
import java.util.Currency

/**
 * Poka-Yoke domain value object: keeps precision exact via BigDecimal and
 * prevents silent cross-currency arithmetic at runtime.
 */
data class Money(
    val amount: BigDecimal,
    val currency: Currency,
) {
    init {
        require(amount > BigDecimal.ZERO) {
            "Money amount must be strictly positive (got $amount)"
        }
        require(amount.scale() <= currency.defaultFractionDigits) {
            "Money scale (${amount.scale()}) exceeds ${currency.currencyCode} fraction digits (${currency.defaultFractionDigits})"
        }
    }

    fun normalized(): Money =
        copy(amount = amount.setScale(currency.defaultFractionDigits, RoundingMode.UNNECESSARY))

    operator fun plus(other: Money): DomainResult<Money> {
        if (currency != other.currency) {
            return DomainResult.Failure(
                code = DomainErrorCode.CURRENCY_MISMATCH,
                message = "Cannot add ${currency.currencyCode} and ${other.currency.currencyCode} without an explicit FX quote.",
            )
        }
        return DomainResult.Success(Money(amount.add(other.amount), currency).normalized())
    }

    companion object {
        fun of(amount: String, isoCurrency: String): DomainResult<Money> =
            try {
                val parsedCurrency = Currency.getInstance(isoCurrency)
                val parsedAmount = BigDecimal(amount)
                DomainResult.Success(Money(parsedAmount, parsedCurrency).normalized())
            } catch (ex: IllegalArgumentException) {
                DomainResult.Failure(
                    code = DomainErrorCode.INVALID_MONEY,
                    message = ex.message ?: "Invalid money value ($amount $isoCurrency)",
                )
            }
    }
}
