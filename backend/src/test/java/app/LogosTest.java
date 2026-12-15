package app;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.security.authentication.TestingAuthenticationToken;

class LogosTest {
  @Test
  void ownerOnlyBoundedAndContentAddressed(@TempDir Path dir) throws Exception {
    var owner = new TestingAuthenticationToken("owner", null, "ROLE_OWNER");
    var logos = new Logos(dir.toString());
    byte[] sample =
        Base64.getDecoder().decode("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA");
    String key = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(sample));
    Path file = dir.resolve(key + ".webp");
    assertEquals(404, logos.get(owner, key).getStatusCode().value());
    Files.write(file, sample);
    assertEquals(403, logos.get(null, key).getStatusCode().value());
    assertEquals(
        403,
        logos
            .get(new TestingAuthenticationToken("guest", null, "ROLE_USER"), key)
            .getStatusCode()
            .value());
    var response = logos.get(owner, key);
    assertArrayEquals(sample, response.getBody());
    assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
    assertEquals(404, logos.get(owner, "../" + key).getStatusCode().value());
    Files.write(file, Arrays.copyOf(sample, sample.length + 1));
    assertEquals(404, logos.get(owner, key).getStatusCode().value());
    Files.write(file, new byte[Logos.MAX_BYTES + 1]);
    assertEquals(404, logos.get(owner, key).getStatusCode().value());
    Files.move(file, dir.resolve("target"));
    Files.createSymbolicLink(file, dir.resolve("target"));
    assertEquals(404, logos.get(owner, key).getStatusCode().value());
  }
}
