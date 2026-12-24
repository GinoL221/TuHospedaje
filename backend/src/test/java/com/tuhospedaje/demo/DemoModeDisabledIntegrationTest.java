package com.tuhospedaje.demo;

import com.tuhospedaje.AbstractIntegrationTest;
import com.tuhospedaje.configuration.DemoProperties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.validation.autoconfigure.ValidationAutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Every other installation: the demo is off by default and leaves nothing behind. */
@SpringBootTest(properties = {"app.demo.guest.password=must-not-leak", "app.demo.admin.password=must-not-leak"})
@AutoConfigureMockMvc
class DemoModeDisabledIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void revealsNoAccountsWhenTheDemoIsOff() throws Exception {
        mockMvc.perform(get("/api/demo"))
                .andExpect(status().isOk())
                .andExpect(content().json("{\"enabled\":false}", org.springframework.test.json.JsonCompareMode.STRICT));
    }

    @Test
    void doesNotBlockWritesWhenTheDemoIsOff() throws Exception {
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void refusesToStartADemoWithoutItsAccounts() {
        var runner = new ApplicationContextRunner().withUserConfiguration(Configuration.class)
                .withConfiguration(AutoConfigurations.of(ValidationAutoConfiguration.class));
        runner.withPropertyValues("app.demo.enabled=true").run(context -> assertThat(context).hasFailed());
        runner.withPropertyValues("app.demo.enabled=false").run(context -> assertThat(context).hasNotFailed());
    }

    @EnableConfigurationProperties(DemoProperties.class)
    static class Configuration {
    }
}
