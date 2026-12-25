package es.scoutsnadino.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.SQLException;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;

/**
 * La base de datos rechaza los datos inválidos. Cada test se deshace al acabar.
 * Tras un error PostgreSQL anula la transacción, así que la sentencia que falla
 * es siempre la última de su test.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@Transactional
class RestriccionesTests {

	// Códigos SQLSTATE de PostgreSQL.
	private static final String NO_NULO = "23502";
	private static final String CLAVE_AJENA = "23503";
	private static final String UNICO = "23505";
	private static final String CHECK = "23514";
	private static final String SIEMPRE_GENERADA = "428C9";

	@Autowired
	JdbcClient jdbc;

	@Test
	void unUsuarioNuevoTomaLosValoresPorDefecto() {
		long id = crearUsuario("akela");

		Boolean correcto = jdbc.sql("""
				select activo and debe_cambiar_clave and intentos_fallidos = 0
				       and creado_en is not null
				       and bloqueado_hasta is null and ultimo_acceso is null
				from usuario where id = ?
				""").param(id).query(Boolean.class).single();

		assertThat(correcto).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "abc", "abcdefghijklmnopqrstuvwxyz1234", "ana.perez_2-b" })
	void aceptaNombresDeUsuarioValidos(String nombre) {
		assertThat(crearUsuario(nombre)).isPositive();
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "ab", "abcdefghijklmnopqrstuvwxyz12345", "Akela", "con espacio", "begoña",
			"ana@ejemplo.es", " akela", "akela\n" })
	void rechazaNombresDeUsuarioInvalidos(String nombre) {
		rechaza(() -> crearUsuario(nombre), CHECK, "usuario_usuario_check");
	}

	@Test
	void rechazaDosUsuariosConElMismoNombre() {
		crearUsuario("akela");

		rechaza(() -> crearUsuario("akela"), UNICO, "usuario_usuario_key");
	}

	@ParameterizedTest
	@ValueSource(strings = { "usuario", "hash_clave", "activo", "debe_cambiar_clave", "intentos_fallidos",
			"creado_en" })
	void rechazaNulosEnUsuario(String columna) {
		long id = crearUsuario("akela");

		// El nombre de la columna sale de la lista de arriba, no de fuera.
		rechaza(() -> jdbc.sql("update usuario set " + columna + " = null where id = ?").param(id).update(),
				NO_NULO, columna);
	}

	@Test
	void rechazaUnUsuarioSinHashDeClave() {
		rechaza(() -> jdbc.sql("insert into usuario (usuario) values ('akela')").update(), NO_NULO, "hash_clave");
	}

	@Test
	void rechazaIntentosFallidosNegativos() {
		long id = crearUsuario("akela");

		rechaza(() -> jdbc.sql("update usuario set intentos_fallidos = -1 where id = ?").param(id).update(),
				CHECK, "usuario_intentos_fallidos_check");
	}

	@Test
	void rechazaElegirElIdDeUnUsuario() {
		rechaza(() -> jdbc.sql("insert into usuario (id, usuario, hash_clave) values (99, 'akela', 'x')").update(),
				SIEMPRE_GENERADA, "id");
	}

	@Test
	void unaEmisionTomaLaFechaActual() {
		long usuario = crearUsuario("akela");
		emitirToken(usuario);

		Boolean conFecha = jdbc.sql("select emitido_en = now() from emision_token where usuario_id = ?")
				.param(usuario).query(Boolean.class).single();

		assertThat(conFecha).isTrue();
	}

	@Test
	void rechazaUnaEmisionSinUsuario() {
		rechaza(() -> jdbc.sql("insert into emision_token (usuario_id) values (null)").update(),
				NO_NULO, "usuario_id");
	}

	@Test
	void rechazaUnaEmisionSinFecha() {
		long usuario = crearUsuario("akela");

		rechaza(() -> jdbc.sql("insert into emision_token (usuario_id, emitido_en) values (?, null)")
				.param(usuario).update(), NO_NULO, "emitido_en");
	}

	@Test
	void rechazaUnaEmisionDeUnUsuarioQueNoExiste() {
		rechaza(() -> emitirToken(-1), CLAVE_AJENA, "emision_token_usuario_id_fkey");
	}

	/** Las bajas son activo = false: borrar la fila perdería quién publicó qué. */
	@Test
	void rechazaBorrarUnUsuarioConEmisiones() {
		long usuario = crearUsuario("akela");
		emitirToken(usuario);

		rechaza(() -> jdbc.sql("delete from usuario where id = ?").param(usuario).update(),
				CLAVE_AJENA, "emision_token_usuario_id_fkey");
	}

	private long crearUsuario(String nombre) {
		return jdbc.sql("insert into usuario (usuario, hash_clave) values (?, 'hash-de-prueba') returning id")
				.param(nombre).query(Long.class).single();
	}

	private void emitirToken(long usuario) {
		jdbc.sql("insert into emision_token (usuario_id) values (?)").param(usuario).update();
	}

	/** Comprueba que falla por la restricción esperada y no por otro error. */
	private void rechaza(ThrowingCallable sentencia, String sqlState, String restriccion) {
		assertThatThrownBy(sentencia).satisfies(error -> {
			Throwable causa = NestedExceptionUtils.getMostSpecificCause(error);
			assertThat(causa).isInstanceOf(SQLException.class).hasMessageContaining('"' + restriccion + '"');
			assertThat(((SQLException) causa).getSQLState()).isEqualTo(sqlState);
		});
	}

}
