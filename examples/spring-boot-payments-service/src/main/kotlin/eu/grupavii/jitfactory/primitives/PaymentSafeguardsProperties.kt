package eu.grupavii.jitfactory.primitives

import org.springframework.boot.context.properties.ConfigurationProperties

@ConfigurationProperties(prefix = "payments.safeguards")
data class PaymentSafeguardsProperties(
    val outboundTimeoutMs: Long = 2500,
    val maxRetries: Int = 2,
    val piiMaskingEnabled: Boolean = true,
)
