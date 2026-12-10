package com.flightready;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class TripControllerTest {
    private static final String DELAY_45 = "{\"type\":\"DELAY\",\"delayMinutes\":45}";

    @Autowired MockMvc mvc;

    @BeforeEach
    void reset() throws Exception {
        mvc.perform(post("/api/trips/FR-1042/reset")).andExpect(status().isOk());
    }

    @Test
    void duplicateDeliveryIsReportedAndNotRepeatedInFeed() throws Exception {
        for (boolean duplicate : new boolean[] {false, true}) {
            mvc.perform(post("/api/trips/FR-1042/changes").header("Idempotency-Key", "abc")
                            .contentType(MediaType.APPLICATION_JSON).content(DELAY_45))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.duplicate").value(duplicate))
                    .andExpect(jsonPath("$.trip.status").value("DELAYED"));
        }
        mvc.perform(get("/api/trips/FR-1042/updates?since=0"))
                .andExpect(jsonPath("$.updates.length()").value(1))
                .andExpect(jsonPath("$.version").value(1));
    }

    @Test
    void missingKeyAndBadBodyAreRejected() throws Exception {
        mvc.perform(post("/api/trips/FR-1042/changes").contentType(MediaType.APPLICATION_JSON).content(DELAY_45))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/trips/FR-1042/changes").header("Idempotency-Key", "x")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"DELAY\",\"delayMinutes\":-5}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void unknownTripIs404() throws Exception {
        mvc.perform(get("/api/trips/nope")).andExpect(status().isNotFound());
    }
}
