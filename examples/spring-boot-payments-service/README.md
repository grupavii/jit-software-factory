# Kotlin / Spring Boot 4 Golden Path Example (`spring-boot-payments-service`)

Kotlin + Spring Boot 4.2 (Java 21, Gradle 9.3) reference service demonstrating:
- **Durable Primitives (`eu.grupavii.jitfactory.primitives`):** Poka-Yoke `Money(amount: BigDecimal, currency: Currency)`, sealed `DomainResult<T>`, `IdempotentLedgerService`, and bound `@ConfigurationProperties` safeguards.
- **Just-in-Time Surface (`eu.grupavii.jitfactory.jit`):** `SettlementExceptionWorkbench` service and REST endpoint assembled strictly through `IdempotentLedgerService`'s masked read view and idempotent write primitive.
- **Live Runtime Andon Cord (`LiveRuntimeSafeguardsTest`):** Boots the real Spring Boot 4 application context to verify bound safeguard beans and guard against silent framework configuration traps (such as leaving `spring.task.execution.pool.max-size` orphaned while `spring.threads.virtual.enabled=true` runs `SimpleAsyncTaskExecutor` unbounded).

## Run
```bash
cd examples/spring-boot-payments-service
./gradlew test
```
