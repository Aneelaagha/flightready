package com.flightready;

import com.flightready.domain.DemoData;
import com.flightready.domain.TripService;
import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@SpringBootApplication
public class FlightReadyApplication {
    public static void main(String[] args) {
        SpringApplication.run(FlightReadyApplication.class, args);
    }

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    TripService tripService(Clock clock) {
        TripService service = new TripService(clock);
        service.reset(DemoData.seed(clock));
        return service;
    }

    /** The demo has no login, so any origin may call the API (lets `expo start` talk to a local server). */
    @Bean
    WebMvcConfigurer cors() {
        return new WebMvcConfigurer() {
            @Override
            public void addCorsMappings(CorsRegistry registry) {
                registry.addMapping("/api/**").allowedOrigins("*").allowedMethods("GET", "POST").allowedHeaders("*");
            }
        };
    }
}
