package eu.grupavii.jitfactory.primitives

enum class DomainErrorCode {
    INVALID_MONEY,
    CURRENCY_MISMATCH,
    INVALID_IDEMPOTENCY_KEY,
    IDEMPOTENCY_CONFLICT,
    ENTRY_NOT_FOUND,
    SAFEGUARD_VIOLATION,
}

sealed interface DomainResult<out T> {
    data class Success<T>(val value: T) : DomainResult<T>
    data class Failure(val code: DomainErrorCode, val message: String) : DomainResult<Nothing>
}
