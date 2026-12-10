package com.flightready.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

public final class DemoData {
    public static final String TRIP_ID = "FR-1042";

    private DemoData() { }

    public static Trip seed(Clock clock) {
        Instant departure = clock.instant().plus(3, ChronoUnit.HOURS).truncatedTo(ChronoUnit.MINUTES);
        return new Trip(TRIP_ID, "A. Rivera", "FR 1042", "TEB", "PBI", departure, departure, 0,
                "B", "B12", Trip.Status.SCHEDULED,
                "Meet your driver at the FBO lounge, door 3.", DriverStatus.PENDING, 0, 0);
    }
}
