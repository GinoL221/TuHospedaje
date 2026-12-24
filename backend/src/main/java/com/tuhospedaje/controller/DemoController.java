package com.tuhospedaje.controller;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.tuhospedaje.configuration.DemoProperties;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/demo")
@RequiredArgsConstructor
@Tag(name = "Demo", description = "Public portfolio demo")
public class DemoController {

    private final DemoProperties properties;

    @GetMapping
    @Operation(summary = "Tell whether this is the public demo",
            description = "In the demo it also returns both shared accounts. Everywhere else only enabled=false.")
    public DemoStatus status() {
        return properties.enabled()
                ? new DemoStatus(true, properties.guest(), properties.admin())
                : new DemoStatus(false, null, null);
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record DemoStatus(boolean enabled, DemoProperties.@Nullable Account guest,
                             DemoProperties.@Nullable Account admin) {
    }
}
