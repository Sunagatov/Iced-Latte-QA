package app;

import java.math.BigDecimal;
import java.net.URI;
import java.time.*;
import java.util.*;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.safety.Safelist;

final class Rules {
  static final Set<String> APPLICATION =
      Set.of(
          "Interested",
          "Planning to apply",
          "Applied",
          "In progress",
          "Waiting for feedback",
          "On hold",
          "Offer received",
          "Offer accepted",
          "Offer declined",
          "Rejected",
          "Withdrawn by candidate",
          "Closed by employer",
          "Closed without confirmed outcome",
          "Joined");
  static final Set<String> COMPANY =
      Set.of(
          "Watching",
          "Active",
          "Cooldown",
          "No suitable roles",
          "No active process",
          "Joined",
          "Closed");
  static final Set<String> STAGE =
      Set.of("Not scheduled", "Scheduled", "Completed", "Rescheduled", "Cancelled", "Missed");
  static final Set<String> PRIORITY = Set.of("High", "Medium", "Low");
  static final Map<String, String> FIELDS =
      Map.of(
          "company",
              "status logo logoKey aliases color industry category website careers size interest"
                  + " compensation cooldown pinned hidden",
          "application",
              "status jobId date priority location arrangement employment source url salaryMin"
                  + " salaryMax currency cv description recruiter hidden department team grade"
                  + " referralPerson gmailThread",
          "stage",
              "status result date time duration score interviewers meeting description questions"
                  + " tasks answers feedback personalFeedback hidden interviewFormat",
          "contact", "company position email phone linkedin telegram history");
  static final Safelist RICH =
      new Safelist()
          .addTags(
              "b", "strong", "i", "em", "ul", "ol", "li", "br", "div", "p", "h3", "blockquote");

  static void check(boolean ok, String message) {
    if (!ok) throw new IllegalArgumentException(message);
  }

  static String normal(String input) {
    return input.strip().toLowerCase(Locale.ROOT);
  }

  static void date(String s) {
    if (s.isEmpty()) return;
    try {
      check(
          s.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") && LocalDate.parse(s).getYear() > 0,
          "Invalid date");
    } catch (DateTimeException e) {
      throw new IllegalArgumentException("Invalid date");
    }
  }

  static void optional(Map<String, String> f, String k, Set<String> choices) {
    if (!f.getOrDefault(k, "").isBlank()) check(choices.contains(f.get(k)), "Invalid " + k);
  }

  static void validate(String kind, Map<String, String> f, Map<String, List<String>> vocab) {
    check(FIELDS.containsKey(kind), "Invalid record type");
    var allowed = List.of(("name notes notesHtml " + FIELDS.get(kind)).split(" "));
    f.forEach(
        (k, v) -> check(allowed.contains(k) && v != null && v.length() <= 100000, "Invalid field"));
    String name = f.getOrDefault("name", "").strip();
    check(!name.isBlank() && name.length() <= 250, "Enter a name of up to 250 characters");
    f.put("name", name);
    f.computeIfPresent(
        "notesHtml",
        (k, v) -> Jsoup.clean(v, "", RICH, new Document.OutputSettings().prettyPrint(false)));
    for (String key : List.of("website", "careers", "url", "meeting", "linkedin", "gmailThread")) {
      if (f.getOrDefault(key, "").isBlank()) continue;
      try {
        URI uri = URI.create(f.get(key));
        if (key.equals("gmailThread")) {
          check(
              "https".equalsIgnoreCase(uri.getScheme())
                  && "mail.google.com".equalsIgnoreCase(uri.getRawAuthority())
                  && uri.getRawPath().startsWith("/mail/")
                  && uri.getRawPath().equals(uri.normalize().getRawPath())
                  && uri.getRawFragment() != null
                  && uri.getRawFragment().matches(".+/[A-Za-z0-9_-]{8,}"),
              "Invalid Gmail thread");
        }
        check(
            uri.isAbsolute()
                && uri.getHost() != null
                && uri.getUserInfo() == null
                && Set.of("https", "http").contains(normal(uri.getScheme())),
            "Invalid link");
      } catch (IllegalArgumentException e) {
        throw new IllegalArgumentException("Use a valid HTTP or HTTPS link");
      }
    }
    date(f.getOrDefault("date", ""));
    date(f.getOrDefault("cooldown", ""));
    for (String k : List.of("hidden", "pinned")) optional(f, k, Set.of("true", "false"));
    String status = f.getOrDefault("status", "");
    switch (kind) {
      case "company" -> {
        check(COMPANY.contains(status), "Invalid company status");
        optional(f, "interest", PRIORITY);
        check(f.getOrDefault("logoKey", "").matches("([0-9a-f]{64})?"), "Invalid logo key");
        check(f.getOrDefault("aliases", "").length() <= 500, "Aliases too long");
        check(f.getOrDefault("color", "#6558d9").matches("#[a-fA-F0-9]{6}"), "Invalid colour");
      }
      case "contact" -> {
        String email = f.getOrDefault("email", "");
        check(email.isEmpty() || email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"), "Invalid email");
      }
      case "application" -> {
        check(
            APPLICATION.contains(status)
                || vocab.getOrDefault("statuses", List.of()).contains(status),
            "Invalid application status");
        optional(f, "priority", PRIORITY);
        optional(f, "employment", Set.of("Permanent", "Contract", "Internship", "Other"));
        optional(f, "arrangement", Set.of("Remote", "Hybrid", "On-site"));
        optional(
            f,
            "source",
            Set.of(
                "Direct application",
                "LinkedIn",
                "Recruiter",
                "Referral",
                "Recruitment agency",
                "Other"));
        String min = f.getOrDefault("salaryMin", "");
        String max = f.getOrDefault("salaryMax", "");
        for (String s : List.of(min, max))
          check(s.isEmpty() || s.matches("[0-9]{1,12}(\\.[0-9]{1,2})?"), "Invalid salary");
        check(
            min.isEmpty()
                || max.isEmpty()
                || new BigDecimal(min).compareTo(new BigDecimal(max)) <= 0,
            "Minimum exceeds maximum");
        String currency = f.getOrDefault("currency", "");
        if (!currency.isEmpty() || !min.isEmpty() || !max.isEmpty()) {
          try {
            Currency.getInstance(currency);
          } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Use a three-letter currency code");
          }
        }
      }
      case "stage" -> {
        check(STAGE.contains(status), "Invalid schedule");
        optional(
            f,
            "interviewFormat",
            Set.of(
                "Video call",
                "Phone call",
                "On-site",
                "Online assessment",
                "Take-home assignment",
                "Other"));
        optional(
            f,
            "result",
            Set.of("Pending", "Passed", "Failed", "Uncertain", "Unknown", "Not applicable"));
        check(f.getOrDefault("score", "").matches("([1-9]|10)?"), "Use a score from 1 to 10");
        check(
            f.getOrDefault("duration", "").matches("([1-9][0-9]{0,5})?"),
            "Enter a positive whole duration");
        String time = f.getOrDefault("time", "");
        String day = f.getOrDefault("date", "");
        check(
            !day.isEmpty()
                || time.isEmpty() && !Set.of("Scheduled", "Rescheduled").contains(status),
            "Enter a date");
        if (!time.isEmpty()) {
          check(time.matches("([01][0-9]|2[0-3]):[0-5][0-9]"), "Invalid time");
          var local = LocalDateTime.parse(day + "T" + time);
          check(
              !ZoneId.of("Europe/London").getRules().getValidOffsets(local).isEmpty(),
              "This London time does not exist");
        }
      }
      default -> throw new IllegalArgumentException("Unsupported record type");
    }
  }
}
