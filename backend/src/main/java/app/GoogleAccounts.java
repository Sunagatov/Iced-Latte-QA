package app;

import java.util.List;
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

    if (!ownerEmail.equalsIgnoreCase(email)) throw denied();
    // Without a pinned Google subject, only Google-managed Gmail addresses qualify.
    if (ownerSubject.isBlank() ? !ownerEmail.endsWith("@gmail.com") : !ownerSubject.equals(sub))
      throw denied();
    var role = new SimpleGrantedAuthority("ROLE_OWNER");
    return new DefaultOidcUser(List.of(role), token);
  }

  private static OAuth2AuthenticationException denied() {
    return new OAuth2AuthenticationException("access_denied");
  }
}
