package com.tuhospedaje.configuration;

import com.tuhospedaje.AbstractIntegrationTest;
import com.tuhospedaje.entity.User;
import com.tuhospedaje.enums.RoleEnum;
import com.tuhospedaje.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Errors the container sends itself (here, a URL refused by Spring Security's firewall) are
 * dispatched to {@code /error}, where the JWT filter does not run and every caller looks
 * anonymous. Answering 401 there would tell the client that a valid session is over.
 *
 * <p>Uses a real server because MockMvc does not perform error dispatches. The server reads
 * from its own thread, so the user is committed (no test transaction) and removed afterwards.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class ErrorDispatchStatusIntegrationTest extends AbstractIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtService jwtService;

    private User user;

    @AfterEach
    void deleteUser() {
        userRepository.delete(user);
    }

    @Test
    void containerErrorsAreNotReportedAsAMissingSession() throws Exception {
        user = userRepository.save(User.builder()
                .firstName("Error")
                .lastName("Dispatch")
                .email("error-dispatch@test.com")
                .password("irrelevant")
                .role(RoleEnum.USER)
                .build());
        String token = jwtService.generateToken(user);

        assertThat(send("/api/favorites", token).statusCode()).isEqualTo(200);
        assertThat(send("/api/favorites", null).statusCode()).isEqualTo(401);

        for (String refusedPath : new String[] {"/api/lodgings;x=1", "/api/lodgings//1"}) {
            assertThat(send(refusedPath, token).statusCode()).as(refusedPath).isEqualTo(403);
            assertThat(send(refusedPath, null).statusCode()).as(refusedPath).isEqualTo(403);
        }
    }

    private HttpResponse<String> send(String path, String accessToken) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
        if (accessToken != null) {
            builder.header("Cookie", "ACCESS_TOKEN=" + accessToken);
        }
        return HttpClient.newHttpClient().send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }
}
