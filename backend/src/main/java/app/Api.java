package app;

import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication
@RestController
@RequestMapping("/api")
class Api {
  private final Board board;
  private final JdbcTemplate db;
  private final UUID owner;

  Api(Board board, JdbcTemplate db, @Value("${OWNER_ID}") UUID owner) {
    this.board = board;
    this.db = db;
    this.owner = owner;
  }

  private UUID owner(Authentication session) {
    if (Access.isOwner(session)) return owner;
    if (session instanceof OAuth2AuthenticationToken login
        && login.isAuthenticated()
        && "google".equals(login.getAuthorizedClientRegistrationId())
        && login.getPrincipal() instanceof OidcUser user
        && login.getAuthorities().stream().anyMatch(a -> "ROLE_MEMBER".equals(a.getAuthority()))) {
      UUID member = GoogleAccounts.workspace(user.getSubject());
      if (!member.equals(owner)) return member;
    }
    throw new ResponseStatusException(HttpStatus.FORBIDDEN);
  }

  @GetMapping("/health")
  Map<String, String> health() {
    db.queryForList("select revision from workspace limit 0");
    return Map.of("status", "ok");
  }

  @GetMapping("/board")
  State get(Authentication user) {
    return board.read(owner(user));
  }

  @PostMapping("/board")
  State post(Authentication user, @RequestBody Change change) {
    try {
      UUID workspace = owner(user);
      if (!Access.isOwner(user)
          && change.commands().stream()
              .anyMatch(c -> "approve".equals(c.action()) || "reject".equals(c.action()))) {
        throw new ResponseStatusException(HttpStatus.FORBIDDEN);
      }
      return board.write(workspace, change);
    } catch (OptimisticLockingFailureException e) {
      throw new ResponseStatusException(HttpStatus.CONFLICT);
    } catch (EmptyResultDataAccessException | NoSuchElementException e) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    } catch (IllegalArgumentException | DataIntegrityViolationException | NullPointerException e) {
      throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT);
    }
  }
}
