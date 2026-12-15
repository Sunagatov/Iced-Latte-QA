package app;

import static org.junit.jupiter.api.Assertions.*;

import java.util.*;
import org.junit.jupiter.api.Test;

class RulesTest {
  @Test
  void scheduling() {
    var f =
        new HashMap<>(
            Map.of(
                "name", "Interview", "date", "2026-03-29", "time", "01:30", "status", "Scheduled"));
    assertThrows(IllegalArgumentException.class, () -> Rules.validate("stage", f, Map.of()));
    f.put("date", "2026-10-25");
    Rules.validate("stage", f, Map.of());
    for (var k :
        Map.of(
                "time",
                "25:10",
                "duration",
                "0",
                "score",
                "11",
                "date",
                "2026-02-29",
                "meeting",
                "javascript:alert(1)")
            .entrySet()) {
      var bad = new HashMap<>(f);
      bad.put(k.getKey(), k.getValue());
      assertThrows(IllegalArgumentException.class, () -> Rules.validate("stage", bad, Map.of()));
    }
  }

  @Test
  void validationAndNotes() {
    var f =
        new HashMap<>(
            Map.of(
                "name",
                "Role",
                "status",
                "Applied",
                "notesHtml",
                "<b id='x'>Hi</b><script>bad()</script>"));
    for (String s : Rules.APPLICATION) {
      f.put("status", s);
      Rules.validate("application", f, Map.of());
    }
    assertEquals("<b>Hi</b>", f.get("notesHtml"));
    f.putAll(Map.of("salaryMin", "2", "salaryMax", "1", "currency", "GBP"));
    assertThrows(IllegalArgumentException.class, () -> Rules.validate("application", f, Map.of()));
    f.put("salaryMax", "3");
    f.put("currency", "QQQ");
    assertThrows(IllegalArgumentException.class, () -> Rules.validate("application", f, Map.of()));
  }

  @Test
  void throttle() {
    var limit = new LoginLimit(java.time.Clock.systemUTC());
    for (int i = 0; i < 8; i++) assertTrue(limit.allowed("local"));
    assertFalse(limit.allowed("local"));
  }
}
