package app;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class Intervia {
  public static void main(String[] args) {
    var application = new SpringApplication(Intervia.class);
    if ("true".equals(System.getenv("MIGRATE_ONLY"))) {
      application.setWebApplicationType(WebApplicationType.NONE);
      try (var ctx = application.run(args)) {
        ctx.getBean(liquibase.integration.spring.SpringLiquibase.class);
      }
    } else {
      application.run(args);
    }
  }
}
