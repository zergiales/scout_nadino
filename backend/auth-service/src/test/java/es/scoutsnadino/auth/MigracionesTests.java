package es.scoutsnadino.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.util.List;

import javax.sql.DataSource;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.transaction.annotation.Transactional;

/** Las migraciones de Flyway se aplican sobre una base de datos vacía. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
class MigracionesTests {

	@Autowired
	Flyway flyway;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	DataSource dataSource;

	@Test
	void seAplicanTodasLasMigraciones() {
		assertThat(flyway.info().applied())
				.extracting(migracion -> migracion.getVersion())
				.containsExactly(MigrationVersion.fromVersion("1"), MigrationVersion.fromVersion("2"));
		assertThat(flyway.info().pending()).isEmpty();
		assertThat(flyway.validateWithResult().validationSuccessful).isTrue();
	}

	@Test
	void creanLasTablasEsperadas() {
		List<String> tablas = jdbc.sql("""
				select table_name from information_schema.tables
				where table_schema = 'public' and table_name <> 'flyway_schema_history'
				""").query(String.class).list();

		assertThat(tablas).containsExactlyInAnyOrder(
				"usuario", "emision_token", "spring_session", "spring_session_attributes");
	}

	@Test
	void emisionTokenTieneIndicePorUsuarioYFecha() {
		List<String> indices = jdbc.sql("""
				select indexdef from pg_indexes
				where schemaname = 'public' and tablename = 'emision_token'
				""").query(String.class).list();

		assertThat(indices).anyMatch(indice -> indice.endsWith("(usuario_id, emitido_en)"));
	}

	/**
	 * V2 es una copia del script de Spring Session. Se ejecuta el original en un
	 * esquema aparte y se comparan: si una actualización lo cambia, esto falla.
	 */
	@Test
	@Transactional
	void lasTablasDeSesionCoincidenConLasDeSpringSession() {
		jdbc.sql("create schema referencia").update();
		jdbc.sql("set local search_path to referencia").update();
		Connection conexion = DataSourceUtils.getConnection(dataSource);
		ScriptUtils.executeSqlScript(conexion,
				new ClassPathResource("org/springframework/session/jdbc/schema-postgresql.sql"));
		jdbc.sql("set local search_path to public").update();

		assertThat(columnas("public")).isNotEmpty().isEqualTo(columnas("referencia"));
		assertThat(restricciones("public")).isNotEmpty().isEqualTo(restricciones("referencia"));
		assertThat(indices("public")).isNotEmpty().isEqualTo(indices("referencia"));
	}

	private List<String> columnas(String esquema) {
		return jdbc.sql("""
				select concat_ws(' ', table_name, column_name, data_type,
				                 character_maximum_length, is_nullable, column_default)
				from information_schema.columns
				where table_schema = ? and table_name like 'spring\\_session%'
				order by table_name, ordinal_position
				""").param(esquema).query(String.class).list();
	}

	private List<String> restricciones(String esquema) {
		return jdbc.sql("""
				select concat_ws(' ', t.relname, c.conname, pg_get_constraintdef(c.oid))
				from pg_constraint c
				join pg_class t on t.oid = c.conrelid
				join pg_namespace n on n.oid = t.relnamespace
				where n.nspname = ? and t.relname like 'spring\\_session%'
				order by t.relname, c.conname
				""").param(esquema).query(String.class).list()
				.stream().map(texto -> texto.replace(esquema + ".", "")).toList();
	}

	private List<String> indices(String esquema) {
		return jdbc.sql("""
				select indexdef from pg_indexes
				where schemaname = ? and tablename like 'spring\\_session%'
				order by indexname
				""").param(esquema).query(String.class).list()
				.stream().map(texto -> texto.replace(esquema + ".", "")).toList();
	}

}
