package app;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.time.Clock;
import java.util.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.*;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.*;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.*;
import org.springframework.security.web.*;
import org.springframework.security.web.authentication.*;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
@ConditionalOnWebApplication
@RestController
class Access {
  private final String email;
  private final String hash;
  private final GoogleAccounts accounts;
  private final boolean google;

  Access(
      @Value("${OWNER_EMAIL}") String email,
      @Value("${OWNER_HASH:}") String hash,
      @Value("${GOOGLE_SUBJECT:}") String subject,
      Environment environment) {
    this.email = email.trim().toLowerCase(Locale.ROOT);
    this.hash = hash;
    accounts = new GoogleAccounts(this.email, subject.trim());
    google = environment.matchesProfiles("google");
    if (!this.email.matches("[^@ ]+@[^@ ]+")
        || (hash.isBlank() && !google)
        || (google && hash.isBlank() && subject.isBlank() && !this.email.endsWith("@gmail.com"))
        || (!hash.isBlank() && !hash.matches("\\$2[aby]\\$1[2-5]\\$[./a-zA-Z0-9]{53}")))
      throw new IllegalStateException("Configure a verified owner and a supported sign-in method");
  }

  @Bean
  BCryptPasswordEncoder encoder() {
    return new BCryptPasswordEncoder(12);
  }

  @Bean
  UserDetailsService users() {
    return name -> {
      if (hash.isEmpty() || !email.equalsIgnoreCase(name.trim()))
        throw new UsernameNotFoundException("Denied");
      return User.withUsername(email).password(hash).roles("OWNER").build();
    };
  }

  static boolean isOwner(Authentication auth) {
    return auth != null
        && auth.isAuthenticated()
        && auth.getAuthorities().stream().anyMatch(a -> "ROLE_OWNER".equals(a.getAuthority()));
  }

  @GetMapping("/api/session")
  Map<String, Object> session(CsrfToken csrf, Authentication auth) {
    return Map.of(
        "csrf",
        csrf.getToken(),
        "authenticated",
        auth != null && auth.isAuthenticated(),
        "owner",
        isOwner(auth),
        "google",
        google,
        "password",
        !hash.isBlank());
  }

  @Bean
  SecurityFilterChain security(
      HttpSecurity http, ObjectProvider<ClientRegistrationRepository> registrations)
      throws Exception {
    RequestMatcher api = request -> request.getRequestURI().startsWith("/api/");
    http.authorizeHttpRequests(
            r ->
                r.requestMatchers(
                        "/",
                        "/index.html",
                        "/assets/**",
                        "/api/session",
                        "/api/health",
                        "/login",
                        "/error")
                    .permitAll()
                    .requestMatchers("/api/board")
                    .hasAnyRole("OWNER", "MEMBER")
                    .requestMatchers("/api/logos/**")
                    .hasRole("OWNER")
                    .anyRequest()
                    .denyAll())
        .headers(
            h ->
                h.contentSecurityPolicy(
                    c ->
                        c.policyDirectives(
                            "default-src 'self'; script-src 'self'; style-src 'self'"
                                + " 'unsafe-inline'; object-src 'none'; frame-ancestors 'none';"
                                + " base-uri 'none'; form-action 'self'")))
        .requestCache(c -> c.disable())
        .exceptionHandling(
            c ->
                c.defaultAuthenticationEntryPointFor(
                    new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED), api))
        .logout(
            l ->
                l.logoutSuccessHandler((req, res, a) -> res.setStatus(204))
                    .invalidateHttpSession(true)
                    .deleteCookies("JSESSIONID"))
        .formLogin(
            f ->
                f.loginPage("/")
                    .loginProcessingUrl("/login")
                    .successHandler((req, res, a) -> res.setStatus(204))
                    .failureHandler((req, res, e) -> res.setStatus(401)))
        .addFilterBefore(
            new LoginLimit(Clock.systemUTC()), UsernamePasswordAuthenticationFilter.class);
    if (google) {
      var requests =
          new DefaultOAuth2AuthorizationRequestResolver(
              registrations.getObject(),
              DefaultOAuth2AuthorizationRequestResolver.DEFAULT_AUTHORIZATION_REQUEST_BASE_URI);
      requests.setAuthorizationRequestCustomizer(OAuth2AuthorizationRequestCustomizers.withPkce());
      http.oauth2Login(
          login ->
              login
                  .loginPage("/")
                  .authorizationEndpoint(e -> e.authorizationRequestResolver(requests))
                  .authorizedClientRepository(new HttpSessionOAuth2AuthorizedClientRepository())
                  .defaultSuccessUrl("/", true)
                  .failureHandler((req, res, e) -> res.sendRedirect("/?denied"))
                  .userInfoEndpoint(
                      info ->
                          info.oidcUserService(
                              request -> accounts.principal(request.getIdToken()))));
    }
    return http.build();
  }
}

// Bound total password work as well as attempts per source.
class LoginLimit extends OncePerRequestFilter {
  private final Clock clock;
  private final Map<String, Integer> attempts = new HashMap<>();
  private long minute;
  private int total;

  LoginLimit(Clock clock) {
    this.clock = clock;
  }

  synchronized boolean allowed(String ip) {
    long current = clock.millis() / 60000;
    if (minute != current) {
      minute = current;
      attempts.clear();
      total = 0;
    }
    return ++total <= 50 && attempts.merge(ip, 1, Integer::sum) <= 8;
  }

  protected void doFilterInternal(
      HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws ServletException, IOException {
    if (req.getServletPath().equals("/login") && req.getMethod().equals("POST")) {
      if (!allowed(req.getRemoteAddr())) {
        res.setStatus(429);
        return;
      }
      String password = req.getParameter("password");
      if (password == null
          || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
        res.setStatus(401);
        return;
      }
    }
    chain.doFilter(req, res);
  }
}
