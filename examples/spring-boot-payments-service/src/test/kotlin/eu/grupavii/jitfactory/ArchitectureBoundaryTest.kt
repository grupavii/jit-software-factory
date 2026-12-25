package eu.grupavii.jitfactory

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.nio.file.Files
import java.nio.file.Path
import kotlin.io.path.extension
import kotlin.io.path.readText

/**
 * Deterministic Andon Cord test enforcing Step 1 & Step 2 boundaries inside the JVM build.
 */
class ArchitectureBoundaryTest {
    private val kotlinRoot = Path.of("src/main/kotlin/eu/grupavii/jitfactory")

    @Test
    fun `durable primitives never import from jit package`() {
        val primitivesDir = kotlinRoot.resolve("primitives")
        val files = Files.walk(primitivesDir).use { stream ->
            stream.filter { Files.isRegularFile(it) && it.extension == "kt" }.toList()
        }
        assertThat(files).isNotEmpty()

        for (file in files) {
            val content = file.readText()
            assertThat(content)
                .withFailMessage("Durable primitive ${file.fileName} must not import from .jit package")
                .doesNotContainPattern("""(?m)^\s*import\s+[\w.]+\.jit\b""")
        }
    }

    @Test
    fun `no monetary property uses floating-point Double or Float`() {
        val files = Files.walk(kotlinRoot).use { stream ->
            stream.filter { Files.isRegularFile(it) && it.extension == "kt" }.toList()
        }
        for (file in files) {
            val content = file.readText()
            assertThat(content)
                .withFailMessage("${file.fileName} uses Double/Float for a monetary field; use Money(BigDecimal, Currency)")
                .doesNotContainPattern("""\b(amount|minorUnits|fee|balance)\s*:\s*(Double|Float)\b""")
        }
    }
}
