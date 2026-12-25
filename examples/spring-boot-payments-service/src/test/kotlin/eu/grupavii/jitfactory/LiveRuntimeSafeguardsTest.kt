package eu.grupavii.jitfactory

import eu.grupavii.jitfactory.jit.SettlementExceptionWorkbench
import eu.grupavii.jitfactory.primitives.PaymentSafeguardsProperties
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.core.env.Environment
import org.springframework.core.task.SimpleAsyncTaskExecutor
import org.springframework.core.task.TaskExecutor

/**
 * Live Runtime Wiring Andon Cord (Step 3):
 * Boots the real Spring Boot 4 context and verifies active safeguard beans and
 * live TaskExecutor concurrency limits so silent YAML regressions fail CI immediately.
 */
@SpringBootTest
class LiveRuntimeSafeguardsTest {
    @Autowired
    private lateinit var safeguards: PaymentSafeguardsProperties

    @Autowired
    private lateinit var environment: Environment

    @Autowired
    private lateinit var taskExecutor: TaskExecutor

    @Autowired
    private lateinit var workbench: SettlementExceptionWorkbench

    @Test
    fun `live Spring Boot 4 safeguard beans stay bounded and active`() {
        assertThat(safeguards.outboundTimeoutMs).isBetween(1L, 10_000L)
        assertThat(safeguards.maxRetries).isBetween(1, 3)
        assertThat(safeguards.piiMaskingEnabled).isTrue()
        assertThat(workbench).isNotNull()
    }

    @Test
    fun `virtual threads do not carry orphaned pool max-size and keep live concurrency bounded`() {
        val virtualThreadsEnabled =
            environment.getProperty("spring.threads.virtual.enabled", Boolean::class.java, false)

        if (virtualThreadsEnabled) {
            assertThat(environment.getProperty("spring.task.execution.pool.max-size"))
                .withFailMessage(
                    "Orphaned Spring Boot 4 config: spring.task.execution.pool.max-size is ignored when spring.threads.virtual.enabled=true. Move the bulkhead to spring.task.execution.simple.concurrency-limit.",
                )
                .isNull()

            assertThat(taskExecutor).isInstanceOf(SimpleAsyncTaskExecutor::class.java)
            val simpleExecutor = taskExecutor as SimpleAsyncTaskExecutor
            assertThat(simpleExecutor.concurrencyLimit)
                .withFailMessage("Live SimpleAsyncTaskExecutor must have a bounded concurrencyLimit (got ${simpleExecutor.concurrencyLimit}).")
                .isPositive()
        }
    }
}
