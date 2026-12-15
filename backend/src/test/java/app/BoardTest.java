package app;

import static java.util.UUID.randomUUID;
import static org.junit.jupiter.api.Assertions.*;

import java.util.*;
import java.util.concurrent.*;
import java.util.stream.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.*;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest(
    properties = {
      "spring.datasource.url=${TEST_DB_URL}",
      "spring.datasource.username=${TEST_DB_USER}",
      "spring.datasource.password=${TEST_DB_PASSWORD}",
      "spring.liquibase.enabled=true",
      "OWNER_EMAIL=owner@example.test",
      "OWNER_ID=22222222-2222-4444-8888-777777777777",
      "OWNER_HASH=$2a$12$aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    })
@EnabledIfEnvironmentVariable(
    named = "TEST_DB_URL",
    matches = "jdbc:postgresql://(localhost|127[.]0[.]0[.]1):[0-9]+/intervia_test")
class BoardTest {
  @Autowired Board board;
  @Autowired JdbcTemplate db;
  UUID a = randomUUID(),
      b = randomUUID(),
      co = randomUUID(),
      app = randomUUID(),
      stage = randomUUID();

  Command cmd(String action, UUID id, String kind, UUID parent, Map<String, String> fields) {
    return new Command(action, id, kind, parent, fields, null, null, null, null, null);
  }

  Command company() {
    return cmd(
        "create",
        co,
        "company",
        null,
        Map.of("name", "Fiction " + co, "status", "Watching", "notes", "confidential"));
  }

  Command role(UUID id) {
    return cmd(
        "create",
        id,
        "application",
        co,
        Map.of("name", "Developer", "jobId", "repeat", "status", "Interested"));
  }

  Command round(UUID id) {
    return cmd(
        "create",
        id,
        "stage",
        app,
        Map.of("name", "Live coding", "status", "Not scheduled", "result", "Pending"));
  }

  State apply(UUID owner, Command... changes) {
    return board.write(
        owner, new Change(randomUUID(), board.read(owner).revision(), List.of(changes)));
  }

  @BeforeEach
  void init() {
    board.read(a);
    board.read(b);
  }

  @Test
  void profilesAreAtomicPrivateAndPreserveHistory() {
    var other = randomUUID();
    var before =
        apply(
            a,
            company(),
            role(app),
            round(stage),
            cmd("create", other, "company", null, Map.of("name", "Another", "status", "Active")));
    var update =
        cmd(
            "profile",
            co,
            null,
            null,
            Map.of(
                "name",
                "New name",
                "aliases",
                "Old name",
                "website",
                "https://example.org",
                "logoKey",
                "a".repeat(64)));
    for (var bad :
        List.of(
            cmd("profile", other, null, null, Map.of("logoKey", "../bad")),
            cmd("profile", other, null, null, Map.of("status", "Closed")),
            cmd("profile", other, null, null, Map.of("careers", "javascript:alert(1)")),
            cmd("profile", app, null, null, Map.of("name", "changed")),
            cmd("edit", other, null, null, Map.of("status", "Closed")),
            update)) {
      assertThrows(IllegalArgumentException.class, () -> apply(a, update, bad));
      assertEquals(before, board.read(a));
    }
    assertThrows(EmptyResultDataAccessException.class, () -> apply(b, update));
    var after = apply(a, update, cmd("profile", other, null, null, Map.of("industry", "Energy")));
    assertEquals(before.revision() + 1, after.revision());
    assertEquals("confidential", after.rows().get(0).fields().get("notes"));
    assertEquals("New name", after.rows().get(0).fields().get("name"));
    assertEquals(before.rows().subList(1, 3), after.rows().subList(1, 3));
    assertEquals(before.catalogue(), after.catalogue());
  }

  @Test
  void pendingApprovalAndPrivateCascade() {
    apply(a, company());
    assertFalse(board.read(b).catalogue().stream().anyMatch(e -> e.name().contains(co.toString())));
    apply(a, role(app), role(randomUUID()), round(stage));
    apply(a, cmd("approve", co, null, null, null));
    var approved =
        board.read(b).catalogue().stream()
            .filter(e -> e.name().contains(co.toString()))
            .findFirst()
            .orElseThrow();
    assertTrue(approved.details().isEmpty());
    assertThrows(
        IllegalArgumentException.class,
        () -> apply(a, new Command("delete", co, null, null, null, null, null, null, 2, 0)));
    assertEquals(4, board.read(a).rows().size());
    apply(a, new Command("delete", co, null, null, null, null, null, null, 2, 1));
    assertEquals(0, board.read(a).rows().size());
    assertTrue(board.read(a).catalogue().contains(approved));
  }

  @Test
  void ownerIsolationAndContactKeys() {
    apply(a, company(), role(app), round(stage));
    assertTrue(board.read(b).rows().isEmpty());
    for (String action : List.of("edit", "merge", "delete", "approve", "order"))
      assertThrows(
          EmptyResultDataAccessException.class,
          () -> apply(b, cmd(action, co, null, null, Map.of())));
    assertThrows(EmptyResultDataAccessException.class, () -> apply(b, role(randomUUID())));
    UUID contact = randomUUID();
    apply(b, cmd("create", contact, "contact", null, Map.of("name", "Private")));
    assertThrows(
        EmptyResultDataAccessException.class,
        () ->
            apply(
                a,
                new Command(
                    "edit",
                    stage,
                    null,
                    null,
                    Map.of(),
                    List.of(contact),
                    null,
                    null,
                    null,
                    null)));
    assertThrows(
        DataIntegrityViolationException.class,
        () ->
            db.update(
                "insert into contact_link(owner,record_id,contact_id) values(?,?,?)",
                a,
                app,
                contact));
    assertThrows(
        DataIntegrityViolationException.class,
        () -> db.update("update entry set parent=? where owner=? and id=?", co, a, stage));
  }

  @Test
  void atomicBatchAndReorder() {
    assertThrows(
        IllegalArgumentException.class,
        () ->
            apply(
                a,
                company(),
                role(app),
                cmd(
                    "create",
                    stage,
                    "stage",
                    app,
                    Map.of("name", "Assessment", "status", "Scheduled"))));
    assertTrue(board.read(a).rows().isEmpty());
    var second = randomUUID();
    apply(a, company(), role(app), round(stage), round(second));
    apply(
        a,
        new Command(
            "order", stage, null, null, null, null, null, List.of(second, stage), null, null));
    assertEquals(
        second,
        board.read(a).rows().stream()
            .filter(e -> e.kind().equals("stage"))
            .findFirst()
            .orElseThrow()
            .id());
    assertThrows(
        IllegalArgumentException.class,
        () ->
            apply(
                a,
                new Command(
                    "order",
                    stage,
                    null,
                    null,
                    null,
                    null,
                    null,
                    List.of(second, app),
                    null,
                    null)));
  }

  @Test
  void competingEditsAndLostAcknowledgement() throws Exception {
    Change original = new Change(randomUUID(), 0, List.of(company()));
    board.write(a, original);
    assertEquals(1, board.write(a, original).rows().size());
    try (var executor = Executors.newFixedThreadPool(2)) {
      var tasks =
          IntStream.range(0, 2)
              .mapToObj(
                  i ->
                      executor.submit(
                          () -> {
                            try {
                              board.write(
                                  a,
                                  new Change(
                                      randomUUID(),
                                      1,
                                      List.of(
                                          cmd(
                                              "edit",
                                              co,
                                              null,
                                              null,
                                              Map.of("notes", "version " + i)))));
                              return 1;
                            } catch (OptimisticLockingFailureException e) {
                              return 0;
                            }
                          }))
              .toList();
      assertEquals(1, tasks.getFirst().get() + tasks.getLast().get());
    }
    assertEquals(2, board.read(a).revision());
  }

  @Test
  void explicitMergePreservesEmptyValues() {
    apply(a, company(), role(app), round(stage));
    var merge =
        cmd(
            "merge",
            app,
            "application",
            co,
            Map.of("name", "Developer", "status", "Applied", "notes", ""));
    apply(a, merge);
    assertEquals(3, board.read(a).rows().size());
    apply(a, role(randomUUID()));
    assertThrows(IllegalArgumentException.class, () -> apply(a, merge));
  }

  @Test
  void sixTimedRoundsAndVocabulary() {
    apply(a, company(), role(app));
    for (int i = 0; i < 6; i++)
      apply(
          a,
          cmd(
              "create",
              randomUUID(),
              "stage",
              app,
              Map.of(
                  "name",
                  "Technical interview",
                  "date",
                  "2026-10-25",
                  "time",
                  "1" + i + ":30",
                  "status",
                  "Completed",
                  "result",
                  "Pending",
                  "score",
                  "7",
                  "duration",
                  "40")));
    apply(a, cmd("vocab", null, "statuses", null, Map.of("name", "Paused")));
    apply(a, cmd("edit", app, null, null, Map.of("status", "Paused")));
    assertTrue(board.read(b).vocab().isEmpty());
    assertEquals(
        6,
        board.read(a).rows().stream()
            .filter(e -> "Pending".equals(e.fields().get("result")))
            .count());
  }
}
