package eu.grupavii.jitfactory

import eu.grupavii.jitfactory.primitives.PaymentSafeguardsProperties
import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.boot.runApplication

@SpringBootApplication
@EnableConfigurationProperties(PaymentSafeguardsProperties::class)
class PaymentsFactoryApplication

fun main(args: Array<String>) {
    runApplication<PaymentsFactoryApplication>(*args)
}
