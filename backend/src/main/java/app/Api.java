package app;

import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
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
    if (session == null
        || session.getAuthorities().stream().noneMatch(a -> "ROLE_OWNER".equals(a.getAuthority())))
      throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    return owner;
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
      return board.write(owner(user), change);
    } catch (OptimisticLockingFailureException e) {
      throw new ResponseStatusException(HttpStatus.CONFLICT);
    } catch (EmptyResultDataAccessException | NoSuchElementException e) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    } catch (IllegalArgumentException | DataIntegrityViolationException | NullPointerException e) {
      throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT);
    }
  }
}
