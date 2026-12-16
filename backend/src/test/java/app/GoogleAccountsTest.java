package app;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;

class GoogleAccountsTest {
  private OidcIdToken token(String address, boolean verified) {
    return OidcIdToken.withTokenValue("sample")
        .issuer(GoogleAccounts.ISSUER)
        .subject("stable-id")
        .claim("email", address)
        .claim("email_verified", verified)
        .build();
  }

  @Test
  void ownerWithoutPinnedSubjectRequiresExactVerifiedGmail() {
    var gmail = new GoogleAccounts("example@gmail.com", "");
    var account = gmail.principal(token("Example@gmail.com", true));
    assertTrue(
        account.getAuthorities().stream().anyMatch(a -> "ROLE_OWNER".equals(a.getAuthority())));
    assertThrows(
        OAuth2AuthenticationException.class,
        () -> gmail.principal(token("example@gmail.com", false)));
    for (var other : java.util.List.of("example+other@gmail.com", "other@gmail.com")) {
      assertThrows(OAuth2AuthenticationException.class, () -> gmail.principal(token(other, true)));
    }
    var thirdParty = new GoogleAccounts("example@example.test", "");
    assertThrows(
        OAuth2AuthenticationException.class,
        () -> thirdParty.principal(token("example@example.test", true)));
  }
}
