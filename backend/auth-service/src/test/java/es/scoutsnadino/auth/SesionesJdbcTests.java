package es.scoutsnadino.auth;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;

/**
 * Spring Session funciona sobre las tablas que crea Flyway. Sin
 * {@code @Transactional}: el repositorio confirma sus propias transacciones.
 */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
class SesionesJdbcTests {

	@Autowired
	JdbcIndexedSessionRepository sesiones;

	@Autowired
	JdbcClient jdbc;

	@Test
	void guardaBuscaPorUsuarioYBorraUnaSesion() {
		comprobar(sesiones);
	}

	private <S extends Session> void comprobar(FindByIndexNameSessionRepository<S> repositorio) {
		S sesion = repositorio.createSession();
		sesion.setAttribute(FindByIndexNameSessionRepository.PRINCIPAL_NAME_INDEX_NAME, "akela");
		repositorio.save(sesion);

		assertThat(repositorio.findByPrincipalName("akela")).containsOnlyKeys(sesion.getId());
		assertThat(contar("spring_session_attributes")).isPositive();

		// Lo que hará una baja: borrar las sesiones abiertas de esa persona.
		repositorio.deleteById(sesion.getId());

		assertThat(repositorio.findById(sesion.getId())).isNull();
		assertThat(contar("spring_session")).isZero();
		assertThat(contar("spring_session_attributes")).isZero();
	}

	private long contar(String tabla) {
		return jdbc.sql("select count(*) from " + tabla).query(Long.class).single();
	}

}
