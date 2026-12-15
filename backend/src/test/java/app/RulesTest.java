package app;

import static org.junit.jupiter.api.Assertions.*;

import java.util.*;
import org.junit.jupiter.api.Test;

class RulesTest {
  @Test
  void recruitmentDetails() {
    var app = new HashMap<>(Map.of(
        "name", "Engineer", "status", "Applied", "referralPerson", "Remy Taylor",
        "department", "Payments", "team", "Money Movement", "grade", "L5",
        "gmailThread", "https://mail.google.com/mail/u/?authuser=user%40example.test#all/19a23456789abcd0"));
    Rules.validate("application", app, Map.of());
    for (String bad : List.of(
        "javascript:alert(1)",
        "https://mail.google.com.example.test/mail/u/0/#all/1234567890",
        "http://mail.google.com/mail/u/0/#all/1234567890",
        "https://mail.google.com/mail/u/0/#inbox",
        "https://mail.google.com/mail/../foo#all/1234567890")) {
      app.put("gmailThread", bad);
      assertThrows(IllegalArgumentException.class, () -> Rules.validate("application", app, Map.of()));
    }
    app.put("gmailThread", "");
    Rules.validate("application", app, Map.of());
    var stage = new HashMap<>(Map.of(
        "name", "Interview", "status", "Completed", "interviewFormat", "Video call"));
    Rules.validate("stage", stage, Map.of());
    stage.put("interviewFormat", "Cosmic");
    assertThrows(IllegalArgumentException.class, () -> Rules.validate("stage", stage, Map.of()));
    app.put("interviewFormat", "On-site");
    assertThrows(IllegalArgumentException.class, () -> Rules.validate("application", app, Map.of()));
  }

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
