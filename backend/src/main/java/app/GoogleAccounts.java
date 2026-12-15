package app;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;

// Spring verifies the signature, client, issuer, expiry and nonce before account selection.
record GoogleAccounts(String ownerEmail, String ownerSubject) {
  static final String ISSUER = "https://accounts.google.com";

  DefaultOidcUser principal(OidcIdToken token) {
    var email = token.getEmail();
    var sub = token.getSubject();
    if (!ISSUER.equals(token.getClaimAsString("iss"))
        || sub == null
        || sub.isBlank()
        || email == null
        || email.isBlank()
        || !Boolean.TRUE.equals(token.getEmailVerified())) throw denied();

    boolean owner = ownerEmail.equalsIgnoreCase(email);
    // Google controls the Gmail namespace. A verified third-party email alone
    // cannot prove continuing ownership of the pre-existing password account.
    if (ownerSubject.isBlank()) {
      if (owner && !ownerEmail.endsWith("@gmail.com")) throw denied();
    } else if (owner != ownerSubject.equals(sub)) {
      throw denied();
    }
    var role = new SimpleGrantedAuthority(owner ? "ROLE_OWNER" : "ROLE_MEMBER");
    return new DefaultOidcUser(List.of(role), token);
  }

  private static OAuth2AuthenticationException denied() {
    return new OAuth2AuthenticationException("access_denied");
  }

  // Stable UUIDv8 namespace. A change of email never changes a member's board.
  static UUID workspace(String subject) {
    try {
      byte[] input = ("intervia\0" + ISSUER + "\0" + subject).getBytes(StandardCharsets.UTF_8);
      var bytes = ByteBuffer.wrap(MessageDigest.getInstance("SHA-256").digest(input));
      return new UUID(
          (bytes.getLong() & 0xffffffffffff0fffL) | 0x8000L,
          (bytes.getLong() & 0x3fffffffffffffffL) | 0x8000000000000000L);
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
