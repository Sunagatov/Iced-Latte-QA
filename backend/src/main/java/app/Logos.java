package app;

import java.io.IOException;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

// Single-owner, read-only mirror of the private company logo bucket.
// The application never receives a Supabase service key.
@RestController
@RequestMapping("/api/logos")
class Logos {
  static final int MAX_BYTES = 65536;
  private final Path directory;

  Logos(@Value("${LOGO_DIRECTORY:/app/company-logos}") String directory) {
    this.directory = Path.of(directory);
  }

  @GetMapping("/{key}")
  ResponseEntity<byte[]> get(Authentication user, @PathVariable String key) {
    if (user == null
        || user.getAuthorities().stream().noneMatch(a -> "ROLE_OWNER".equals(a.getAuthority())))
      return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
    if (!key.matches("[0-9a-f]{64}")) return ResponseEntity.notFound().build();
    Path file = directory.resolve(key + ".webp");
    if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS))
      return ResponseEntity.notFound().build();
    try (var stream = Files.newInputStream(file, LinkOption.NOFOLLOW_LINKS)) {
      byte[] data = stream.readNBytes(MAX_BYTES + 1);
      if (data.length < 20
          || data.length > MAX_BYTES
          || !Arrays.equals(data, 0, 4, new byte[] {'R', 'I', 'F', 'F'}, 0, 4)
          || !Arrays.equals(data, 8, 12, new byte[] {'W', 'E', 'B', 'P'}, 0, 4)
          || !MessageDigest.isEqual(
              HexFormat.of().parseHex(key), MessageDigest.getInstance("SHA-256").digest(data)))
        return ResponseEntity.notFound().build();
      return ResponseEntity.ok()
          .cacheControl(CacheControl.noStore().cachePrivate())
          .contentType(MediaType.parseMediaType("image/webp"))
          .body(data);
    } catch (IOException e) {
      return ResponseEntity.notFound().build();
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
