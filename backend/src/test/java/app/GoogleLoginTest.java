package app;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.*;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.*;
import com.sun.net.httpserver.*;
import java.io.IOException;
import java.net.*;
import java.net.http.*;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.*;
import tools.jackson.databind.*;
import tools.jackson.databind.json.JsonMapper;

// Run the actual code exchange against a loopback token endpoint and fresh signing keys.
// No Google credentials or interactive browser are required.
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
      "server.address=127.0.0.1",
      "server.port=0",
      "SECURE_COOKIE=false",
      "spring.datasource.url=${TEST_DB_URL}",
      "spring.datasource.username=${TEST_DB_USER}",
      "spring.datasource.password=${TEST_DB_PASSWORD}",
      "spring.liquibase.enabled=true",
      "OWNER_EMAIL=owner@example.test",
      "OWNER_ID=44444444-4444-4444-8444-444444444444",
      "GOOGLE_SUBJECT=owner-id",
      "GOOGLE_CLIENT_ID=synthetic",
      "GOOGLE_CLIENT_SECRET=synthetic",
      "ORIGIN=https://app.example.test"
    })
@ActiveProfiles("google")
@EnabledIfEnvironmentVariable(
    named = "TEST_DB_URL",
    matches = "jdbc:postgresql://(localhost|127[.]0[.]0[.]1):[0-9]+/intervia_test")
class GoogleLoginTest {
  static final JsonMapper JSON = new JsonMapper();
  static final String CALLBACK = "/login/oauth2/code/google";
  static HttpServer provider;
  static RSAKey key;
  static volatile String token;
  static volatile String challenge;
  @LocalServerPort int port;

  @DynamicPropertySource
  static void provider(DynamicPropertyRegistry properties) throws Exception {
    key = new RSAKeyGenerator(2048).keyID("synthetic").generate();
    provider = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    provider.createContext("/keys", e -> respond(e, new JWKSet(key.toPublicJWK()).toString()));
    provider.createContext(
        "/token",
        e -> {
          var form = query(new String(e.getRequestBody().readAllBytes(), UTF_8));
          try {
            var hash =
                MessageDigest.getInstance("SHA-256")
                    .digest(form.get("code_verifier").getBytes(UTF_8));
            if (!challenge.equals(Base64.getUrlEncoder().withoutPadding().encodeToString(hash)))
              throw new IllegalArgumentException("PKCE mismatch");
            respond(
                e,
                JSON.writeValueAsString(
                    Map.of(
                        "access_token",
                        "temporary",
                        "token_type",
                        "Bearer",
                        "expires_in",
                        300,
                        "id_token",
                        token)));
          } catch (Exception ex) {
            e.sendResponseHeaders(400, -1);
            e.close();
          }
        });
    provider.start();
    String root = "http://127.0.0.1:" + provider.getAddress().getPort();
    String prefix = "spring.security.oauth2.client.provider.google.";
    properties.add(prefix + "token-uri", () -> root + "/token");
    properties.add(prefix + "jwk-set-uri", () -> root + "/keys");
  }

  @AfterAll
  static void stop() {
    if (provider != null) provider.stop(0);
  }

  static void respond(HttpExchange exchange, String body) throws IOException {
    try (exchange) {
      exchange.getResponseHeaders().set("Content-Type", "application/json");
      byte[] bytes = body.getBytes(UTF_8);
      exchange.sendResponseHeaders(200, bytes.length);
      exchange.getResponseBody().write(bytes);
    }
  }

  static Map<String, String> query(String raw) {
    Map<String, String> result = new HashMap<>();
    for (String kv : raw.split("&")) {
      String[] parts = kv.split("=", 2);
      result.put(parts[0], URLDecoder.decode(parts[1], UTF_8));
    }
    return result;
  }

  class Browser implements AutoCloseable {
    final HttpClient http = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();

    public void close() {
      http.close();
    }

    HttpResponse<String> request(String path, String body, String csrf, int expected)
        throws Exception {
      var req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path));
      if (body != null)
        req.header("Content-Type", "application/json")
            .header("X-CSRF-TOKEN", csrf)
            .POST(HttpRequest.BodyPublishers.ofString(body));
      var response = http.send(req.build(), HttpResponse.BodyHandlers.ofString());
      assertEquals(expected, response.statusCode(), path);
      return response;
    }

    JsonNode get(String path) throws Exception {
      return JSON.readTree(request(path, null, null, 200).body());
    }

    void post(String path, String body, int expected) throws Exception {
      request(path, body, get("/api/session").get("csrf").asString(), expected);
    }

    String redirect(String path) throws Exception {
      return request(path, null, null, 302).headers().firstValue("location").orElseThrow();
    }

    void login(String sub, String email, String failure) throws Exception {
      assertTrue(get("/api/session").get("google").asBoolean());
      URI dest = URI.create(redirect("/oauth2/authorization/google"));
      assertEquals("accounts.google.com", dest.getHost());
      var params = query(dest.getRawQuery());
      assertEquals("https://app.example.test" + CALLBACK, params.get("redirect_uri"));
      assertEquals(Set.of("openid", "email"), Set.of(params.get("scope").split(" ")));
      assertEquals("S256", params.get("code_challenge_method"));
      challenge = params.get("code_challenge");
      Instant now = Instant.now();
      var claims =
          new JWTClaimsSet.Builder()
              .issuer(GoogleAccounts.ISSUER)
              .subject(sub)
              .audience(failure.equals("audience") ? "another" : "synthetic")
              .issueTime(Date.from(now))
              .expirationTime(Date.from(now.plusSeconds(300)))
              .claim("nonce", failure.equals("nonce") ? "wrong" : params.get("nonce"))
              .claim("email", email)
              .claim("email_verified", !failure.equals("unverified"))
              .build();
      var jwt =
          new SignedJWT(
              new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("synthetic").build(), claims);
      jwt.sign(
          new RSASSASigner(
              failure.equals("signature") ? new RSAKeyGenerator(2048).generate() : key));
      token = jwt.serialize();
      String state = failure.equals("state") ? "wrong" : params.get("state");
      String target = redirect(CALLBACK + "?code=test&state=" + URLEncoder.encode(state, UTF_8));
      assertEquals(failure.isEmpty() ? "/" : "/?denied", target);
      assertEquals(failure.isEmpty(), get("/api/session").get("authenticated").asBoolean());
    }
  }

  @Test
  void newAccountIsPrivateAndReturnsToSameBoard() throws Exception {
    String sub = UUID.randomUUID().toString(), id = UUID.randomUUID().toString();
    try (var first = new Browser()) {
      first.login(sub, "first@example.test", "");
      assertFalse(first.get("/api/session").get("owner").asBoolean());
      assertTrue(first.get("/api/board").get("rows").isEmpty());
      String create =
          """
          {"request":"%s","revision":0,"commands":[{"action":"create","kind":"company",
          "id":"%s","fields":{"name":"Private %s","status":"Watching"}}]}
          """
              .formatted(UUID.randomUUID(), id, id);
      first.request("/api/board", create, "wrong", 403);
      first.post("/api/board", create, 200);
      first.post(
          "/api/board",
          """
          {"request":"%s","revision":1,"commands":[{"action":"approve","id":"%s"}]}
          """
              .formatted(UUID.randomUUID(), id),
          403);
      first.request("/api/logos/" + "a".repeat(64), null, null, 403);
      first.post("/logout", "", 204);
      first.request("/api/board", null, null, 401);
    }
    try (var again = new Browser();
        var other = new Browser();
        var owner = new Browser()) {
      again.login(sub, "changed@example.test", "");
      assertEquals(id, again.get("/api/board").get("rows").get(0).get("id").asString());
      other.login(UUID.randomUUID().toString(), "first@example.test", "");
      assertTrue(other.get("/api/board").get("rows").isEmpty());
      owner.login("owner-id", "owner@example.test", "");
      assertTrue(owner.get("/api/session").get("owner").asBoolean());
      assertFalse(owner.get("/api/board").toString().contains(id));
    }
  }

  @Test
  void rejectsInvalidExchangeOrOwnerBinding() throws Exception {
    for (String failure :
        List.of(
            "unverified", "state", "nonce", "signature", "audience", "wrong-sub", "wrong-email")) {
      try (var browser = new Browser()) {
        browser.login(
            failure.equals("wrong-sub") ? "wrong" : "owner-id",
            failure.equals("wrong-email") ? "other@example.test" : "owner@example.test",
            failure);
        browser.request("/api/board", null, null, 401);
      }
    }
  }
}
