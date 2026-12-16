package app;

import static app.Rules.*;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;
import org.springframework.dao.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

record Entry(
    UUID id,
    String kind,
    UUID parent,
    Map<String, String> fields,
    List<UUID> links,
    UUID catalog,
    String review) {}

record Canonical(UUID id, String name, Map<String, String> details) {}

record State(
    long revision,
    Map<String, String> prefs,
    Map<String, List<String>> vocab,
    List<Entry> rows,
    List<Canonical> catalogue) {}

record Command(
    String action,
    UUID id,
    String kind,
    UUID parent,
    Map<String, String> fields,
    List<UUID> links,
    UUID catalog,
    List<UUID> order,
    Integer applications,
    Integer stages) {
  boolean review() {
    return "approve".equals(action) || "reject".equals(action);
  }

  void validateInput() {
    check(action != null, "Missing action");
    if (!"prefs".equals(action) && !"vocab".equals(action)) check(id != null, "Missing identifier");
    if ("create".equals(action) || "vocab".equals(action)) check(kind != null, "Missing kind");
    if (Set.of("create", "edit", "merge", "profile", "prefs", "vocab").contains(action))
      check(
          fields != null && fields.values().stream().noneMatch(Objects::isNull), "Invalid fields");
    if (links != null)
      check(
          links.stream().noneMatch(Objects::isNull) && new HashSet<>(links).size() == links.size(),
          "Invalid contacts");
  }
}

record Change(UUID request, long revision, List<Command> commands) {
  void validateInput() {
    check(request != null && commands != null && !commands.isEmpty(), "Missing change");
    var ids = new HashSet<UUID>();
    for (var command : commands) {
      check(command != null, "Missing command");
      command.validateInput();
      if (commands.size() == 1) return;
      boolean compatible =
          switch (commands.getFirst().action()) {
            case "profile" -> "profile".equals(command.action());
            case "approve", "reject" -> command.review();
            case "create", "merge" -> Set.of("create", "merge").contains(command.action());
            default -> false;
          };
      check(compatible && ids.add(command.id()), "Invalid batch");
    }
  }
}

@Service
class Board {
  private final JdbcTemplate db;
  private final JsonMapper json;

  Board(JdbcTemplate db, JsonMapper json) {
    this.db = db;
    this.json = json;
  }

  private Map<String, String> fields(String value) {
    return json.readValue(value, new TypeReference<Map<String, String>>() {});
  }

  private Entry row(ResultSet rs, int ignored) throws SQLException {
    var ids = (UUID[]) rs.getArray("links").getArray();
    return new Entry(
        rs.getObject("id", UUID.class),
        rs.getString("kind"),
        rs.getObject("parent", UUID.class),
        fields(rs.getString("fields")),
        List.of(ids),
        rs.getObject("catalog_id", UUID.class),
        rs.getString("state"));
  }

  // All writes lock the same workspace. The shared lock keeps the snapshot
  // consistent while allowing simultaneous readers, including on first login.
  @Transactional
  public State read(UUID owner) {
    String sql = "select * from workspace where owner=? for share";
    var workspace = db.queryForList(sql, owner);
    if (!workspace.isEmpty()) return snapshot(owner, workspace.getFirst());
    db.update("insert into workspace(owner) values (?) on conflict do nothing", owner);
    return snapshot(owner, db.queryForMap(sql, owner));
  }

  private State snapshot(UUID owner, Map<String, Object> state) {
    Map<String, List<String>> vocab =
        json.readValue(state.get("vocabulary").toString(), new TypeReference<>() {});
    var rows =
        db.query(
            """
            select e.*, s.state, array(select contact_id from contact_link l
              where l.owner=e.owner and l.record_id=e.id order by contact_id) as links
            from entry e left join submission s on s.owner=e.owner and s.company_id=e.id
            where e.owner=? order by position,id
            """,
            this::row,
            owner);
    var catalogue =
        db.query(
            "select * from catalogue order by name",
            (r, i) ->
                new Canonical(
                    r.getObject("id", UUID.class),
                    r.getString("name"),
                    fields(r.getString("details"))));
    return new State(
        (long) state.get("revision"),
        fields(state.get("preferences").toString()),
        vocab,
        rows,
        catalogue);
  }

  // One locked revision covers hierarchy, relationship updates and preference writes.
  @Transactional
  public State write(UUID owner, Change change) {
    change.validateInput();
    var workspace = db.queryForMap("select * from workspace where owner=? for update", owner);
    long revision = (long) workspace.get("revision");
    if (db.update(
            "insert into receipt(owner,request_id) values(?,?) on conflict do nothing",
            owner,
            change.request())
        == 0) {
      if (revision != change.revision() + 1) throw new OptimisticLockingFailureException("Reload");
      return snapshot(owner, workspace);
    }
    if (change.revision() != revision) throw new OptimisticLockingFailureException("Reload");
    Command first = change.commands().getFirst();
    if ("prefs".equals(first.action())) {
      String preferences = json.writeValueAsString(first.fields());
      check(first.fields().size() <= 32 && preferences.length() <= 500000, "Invalid preferences");
      workspace =
          db.queryForMap(
              "update workspace set preferences=?::jsonb, revision=revision+1 where owner=?"
                  + " returning *",
              preferences,
              owner);
    } else {
      apply(owner, snapshot(owner, workspace), change.commands());
      workspace =
          db.queryForMap(
              "update workspace set revision=revision+1 where owner=? returning *", owner);
    }
    db.update("delete from receipt where owner=? and applied_at<now()-interval '7 days'", owner);
    return snapshot(owner, workspace);
  }

  private void apply(UUID owner, State state, List<Command> commands) {
    var entries = new LinkedHashMap<UUID, Entry>();
    state.rows().forEach(e -> entries.put(e.id(), e));
    if (commands.getFirst().review()) {
      review(owner, entries, commands);
      return;
    }
    for (Command c : commands) {
      switch (c.action()) {
        case "profile" -> {
          Entry company = existing(entries, c.id());
          check(
              "company".equals(company.kind())
                  && c.links() == null
                  && !c.fields().isEmpty()
                  && Set.of("name", "aliases", "website", "careers", "industry", "logoKey")
                      .containsAll(c.fields().keySet()),
              "Invalid company profile");
          save(owner, state, entries, c);
        }
        case "vocab" -> addOption(owner, state, c);
        case "create", "edit", "merge" -> save(owner, state, entries, c);
        case "order" -> reorder(owner, entries, c);
        case "delete" -> delete(owner, entries, c);
        default -> throw new IllegalArgumentException("Unsupported change");
      }
    }
  }

  private void addOption(UUID owner, State state, Command c) {
    String group = c.kind(), value = c.fields().getOrDefault("name", "").strip();
    check(
        Set.of("statuses", "types", "categories", "industries").contains(group)
            && !value.isBlank()
            && value.length() <= 100,
        "Invalid option");
    var list = state.vocab().computeIfAbsent(group, k -> new ArrayList<>());
    check(list.stream().noneMatch(value::equalsIgnoreCase), "Already exists");
    if ("statuses".equals(group)) {
      check(APPLICATION.stream().noneMatch(value::equalsIgnoreCase), "Already exists");
      if ("true".equals(c.fields().get("closed")))
        state.vocab().computeIfAbsent("terminal", k -> new ArrayList<>()).add(value);
    }
    list.add(value);
    db.update(
        "update workspace set vocabulary=?::jsonb where owner=?",
        json.writeValueAsString(state.vocab()),
        owner);
  }

  private void reorder(UUID owner, Map<UUID, Entry> entries, Command c) {
    Entry target = existing(entries, c.id());
    var siblings =
        entries.values().stream()
            .filter(
                e -> Objects.equals(e.parent(), target.parent()) && e.kind().equals(target.kind()))
            .map(Entry::id)
            .toList();
    check(
        c.order() != null
            && c.order().size() == siblings.size()
            && new HashSet<>(c.order()).containsAll(siblings),
        "Invalid order");

    db.update(
        """
        update entry e set position = ordered.position - 1
        from unnest(?::uuid[]) with ordinality as ordered(id,position)
        where e.owner=? and e.id=ordered.id and e.position<>ordered.position-1
        """,
        c.order().toArray(UUID[]::new),
        owner);
  }

  private void delete(UUID owner, Map<UUID, Entry> entries, Command c) {
    Entry target = existing(entries, c.id());
    var children =
        entries.values().stream()
            .filter(e -> target.id().equals(e.parent()) && e.kind().equals("application"))
            .map(Entry::id)
            .collect(java.util.stream.Collectors.toSet());
    long stages =
        entries.values().stream()
            .filter(
                e ->
                    e.kind().equals("stage")
                        && (target.id().equals(e.parent()) || children.contains(e.parent())))
            .count();
    check(
        Objects.equals(c.applications(), children.size())
            && Objects.equals(c.stages(), (int) stages),
        "Confirm affected records");
    db.update("delete from entry where owner=? and id=?", owner, target.id());
  }

  private Entry existing(Map<UUID, Entry> entries, UUID id) {
    var entry = entries.get(id);
    if (entry == null) throw new EmptyResultDataAccessException(1);
    return entry;
  }

  private void save(UUID owner, State state, Map<UUID, Entry> entries, Command c) {
    boolean create = "create".equals(c.action());
    Entry old = create ? null : existing(entries, c.id());
    check(!create || !entries.containsKey(c.id()), "Duplicate identifier");
    String kind = create ? c.kind() : old.kind();
    UUID parent = create ? c.parent() : old.parent();
    if (parent != null) {
      Entry p = existing(entries, parent);
      check(
          ("company".equals(p.kind()) && "application".equals(kind))
              || ("application".equals(p.kind()) && "stage".equals(kind)),
          "Invalid parent");
    } else check(Set.of("company", "contact").contains(kind), "Missing parent");
    Map<String, String> values = new HashMap<>();
    if (!create) values.putAll(old.fields());
    if ("merge".equals(c.action())) {
      check(
          "application".equals(kind) && parent.equals(c.parent()) && c.links() == null,
          "Invalid merge");
      var matches =
          state.rows().stream()
              .filter(e -> parent.equals(e.parent()) && matches(e.fields(), c.fields()))
              .toList();
      check(matches.size() == 1 && matches.getFirst().id().equals(c.id()), "Ambiguous merge");
      c.fields()
          .forEach(
              (key, v) -> {
                check(
                    Set.of(
                            "name",
                            "status",
                            "priority",
                            "jobId",
                            "date",
                            "notes",
                            "department",
                            "team",
                            "grade",
                            "referralPerson",
                            "gmailThread")
                        .contains(key),
                    "Invalid import field");
                if (!v.isBlank()) {
                  values.put(key, v);
                  if (key.equals("notes")) values.remove("notesHtml");
                }
              });
    } else values.putAll(c.fields());
    UUID catalog = create ? c.catalog() : old.catalog();
    if (catalog != null) {
      var company =
          state.catalogue().stream().filter(e -> e.id().equals(catalog)).findFirst().orElseThrow();
      check(
          kind.equals("company") && company.name().equals(values.get("name")),
          "Use the catalogue name");
    }
    validate(kind, values, state.vocab());
    List<UUID> previousLinks = create ? List.of() : old.links();
    List<UUID> links = c.links() == null ? previousLinks : c.links();
    check(links.isEmpty() || Set.of("application", "stage").contains(kind), "Invalid contacts");
    for (UUID id : links) check(existing(entries, id).kind().equals("contact"), "Invalid contact");
    String body = json.writeValueAsString(values);
    if (create) {
      db.update(
          """
          insert into entry(owner,id,kind,parent,fields,position,catalog_id)
          values(?,?,?,?,?::jsonb,(select coalesce(max(position),-1)+1 from entry where owner=?),?)
          """,
          owner,
          c.id(),
          kind,
          parent,
          body,
          owner,
          catalog);
      if ("company".equals(kind) && catalog == null) {
        check(
            state.catalogue().stream()
                .noneMatch(a -> normal(a.name()).equals(normal(values.get("name")))),
            "Choose the approved company");
        db.update(
            "insert into submission(owner,company_id,proposed_name,state) values(?,?,?,'pending')",
            owner,
            c.id(),
            values.get("name"));
      }
    } else {
      db.update("update entry set fields=?::jsonb where owner=? and id=?", body, owner, c.id());
      if ("company".equals(kind)
          && catalog == null
          && !values.get("name").equals(old.fields().get("name")))
        db.update(
            "update submission set proposed_name=?,state='pending',reviewed_at=null where owner=?"
                + " and company_id=?",
            values.get("name"),
            owner,
            c.id());
    }
    if (c.links() != null && !Set.copyOf(previousLinks).equals(Set.copyOf(links))) {
      if (!previousLinks.isEmpty())
        db.update("delete from contact_link where owner=? and record_id=?", owner, c.id());
      if (!links.isEmpty())
        db.update(
            "insert into contact_link(owner,record_id,contact_id) select ?,?,unnest(?::uuid[])",
            owner,
            c.id(),
            links.toArray(UUID[]::new));
    }
    entries.put(c.id(), new Entry(c.id(), kind, parent, values, links, catalog, null));
  }

  private boolean matches(Map<String, String> a, Map<String, String> b) {
    String key =
        !a.getOrDefault("jobId", "").isBlank() && !b.getOrDefault("jobId", "").isBlank()
            ? "jobId"
            : "name";
    return normal(a.get(key)).equals(normal(b.getOrDefault(key, "")));
  }

  private void review(UUID owner, Map<UUID, Entry> entries, List<Command> decisions) {
    for (Command c : decisions)
      check("pending".equals(existing(entries, c.id()).review()), "Already reviewed");

    UUID[] approved =
        decisions.stream()
            .filter(c -> "approve".equals(c.action()))
            .map(Command::id)
            .toArray(UUID[]::new);
    if (approved.length > 0) {
      // Publish only names. A prior approval may already define the canonical spelling.
      db.update(
          """
          insert into catalogue(id,name)
          select gen_random_uuid(), fields->>'name' from entry where owner=? and id=any(?::uuid[])
          on conflict do nothing
          """,
          owner,
          approved);
      db.update(
          """
          update entry e set catalog_id=c.id, fields=jsonb_set(e.fields,'{name}',to_jsonb(c.name))
          from catalogue c where lower(trim(c.name))=lower(trim(e.fields->>'name'))
          and e.owner=? and e.id=any(?::uuid[])
          """,
          owner,
          approved);
    }
    db.update(
        """
        update submission set state=case when company_id=any(?::uuid[]) then 'approved' else 'rejected' end,
          reviewed_at=now()
        where owner=? and company_id=any(?::uuid[])
        """,
        approved,
        owner,
        decisions.stream().map(Command::id).toArray(UUID[]::new));
  }
}
