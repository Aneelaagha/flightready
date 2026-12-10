package com.flightready.domain;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

/** Immutable itinerary snapshot. Each with* method returns this when nothing changes, else a copy with version + 1. */
public record Trip(String id, String passenger, String flight, String origin, String destination,
                   Instant scheduledDeparture, Instant estimatedDeparture, int delayMinutes,
                   String terminal, String gate, Status status, String pickup,
                   DriverStatus driverStatus, int driverEtaMinutes, long version) {

    public enum Status { SCHEDULED, DELAYED, CANCELLED }

    public Trip withDelay(int minutes) {
        if (minutes == delayMinutes) return this;
        return new Trip(id, passenger, flight, origin, destination, scheduledDeparture,
                scheduledDeparture.plus(minutes, ChronoUnit.MINUTES), minutes, terminal, gate,
                minutes > 0 ? Status.DELAYED : Status.SCHEDULED, pickup, driverStatus, driverEtaMinutes, version + 1);
    }

    public Trip withGate(String newGate) {
        if (newGate.equals(gate)) return this;
        return new Trip(id, passenger, flight, origin, destination, scheduledDeparture,
                estimatedDeparture, delayMinutes, terminal, newGate, status, pickup, driverStatus, driverEtaMinutes, version + 1);
    }

    public Trip withTerminal(String newTerminal) {
        if (newTerminal.equals(terminal)) return this;
        return new Trip(id, passenger, flight, origin, destination, scheduledDeparture,
                estimatedDeparture, delayMinutes, newTerminal, gate, status, pickup, driverStatus, driverEtaMinutes, version + 1);
    }

    public Trip cancelled() {
        if (status == Status.CANCELLED) return this;
        return new Trip(id, passenger, flight, origin, destination, scheduledDeparture,
                estimatedDeparture, delayMinutes, terminal, gate, Status.CANCELLED, pickup, driverStatus, driverEtaMinutes, version + 1);
    }

    /** Driver progress only moves forward, so a late "assigned" message cannot undo "arrived". */
    public Trip withDriver(DriverStatus next, int etaMinutes) {
        if (next.ordinal() < driverStatus.ordinal()) return this;
        int eta = next == DriverStatus.EN_ROUTE ? etaMinutes : 0;
        if (next == driverStatus && eta == driverEtaMinutes) return this;
        return new Trip(id, passenger, flight, origin, destination, scheduledDeparture,
                estimatedDeparture, delayMinutes, terminal, gate, status, pickup, next, eta, version + 1);
    }
}
