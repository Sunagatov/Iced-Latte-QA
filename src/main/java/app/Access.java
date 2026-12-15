package app;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.time.Clock;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.*;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.*;
import org.springframework.security.core.authority.*;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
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
  private final String subject;
  private final boolean google;

  Access(
      @Value("${OWNER_EMAIL}") String email,
      @Value("${OWNER_HASH:}") String hash,
      @Value("${GOOGLE_SUBJECT:}") String subject,
      Environment environment) {
    this.email = email.trim().toLowerCase(Locale.ROOT);
    this.hash = hash;
    this.subject = subject;
    google = environment.matchesProfiles("google");
    if (!this.email.matches("[^@ ]+@[^@ ]+")
        || (hash.isBlank() && !google)
        || (google && subject.isBlank())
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

  @GetMapping("/api/session")
  Map<String, Object> session(CsrfToken csrf, Authentication auth) {
    return Map.of(
        "csrf",
        csrf.getToken(),
        "authenticated",
        auth != null,
        "google",
        google,
        "password",
        !hash.isBlank());
  }

  @Bean
  SecurityFilterChain security(HttpSecurity http) throws Exception {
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
                    .requestMatchers("/api/**")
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
      var loader = new OidcUserService();
      http.oauth2Login(
          login ->
              login
                  .loginPage("/")
                  .defaultSuccessUrl("/", true)
                  .failureUrl("/?denied")
                  .userInfoEndpoint(
                      info ->
                          info.oidcUserService(
                              request -> {
                                var user = loader.loadUser(request);
                                if (!Boolean.TRUE.equals(user.getEmailVerified())
                                    || !email.equalsIgnoreCase(user.getEmail())
                                    || !subject.equals(user.getSubject()))
                                  throw new OAuth2AuthenticationException("access_denied");
                                return new DefaultOidcUser(
                                    List.of(new SimpleGrantedAuthority("ROLE_OWNER")),
                                    user.getIdToken());
                              })));
    }
    return http.build();
  }
}

// A single-owner service. Bound total password work as well as attempts per source.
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
