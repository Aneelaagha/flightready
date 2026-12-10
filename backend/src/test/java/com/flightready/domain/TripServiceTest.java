package com.flightready.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class TripServiceTest {
    private static final String ID = DemoData.TRIP_ID;
    private TripService service;

    private static ChangeRequest delay(int minutes) {
        return new ChangeRequest(ChangeType.DELAY, minutes, null, null, null, null);
    }

    private static ChangeRequest driver(DriverStatus status, Integer eta) {
        return new ChangeRequest(ChangeType.DRIVER, null, null, null, status, eta);
    }

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-01-01T12:00:00Z"), ZoneOffset.UTC);
        service = new TripService(clock);
        service.reset(DemoData.seed(clock));
    }

    @Test
    void delayMovesEstimatedDepartureAndNotifiesOnce() {
        TripService.ApplyResult r = service.apply(ID, "k1", delay(45));
        assertFalse(r.duplicate());
        assertEquals(Trip.Status.DELAYED, r.trip().status());
        assertEquals(r.trip().scheduledDeparture().plusSeconds(45 * 60), r.trip().estimatedDeparture());
        assertEquals("Departure delayed 45 min.", r.update().message());
    }

    @Test
    void sameIdempotencyKeyNeverCreatesSecondAlert() {
        TripService.ApplyResult first = service.apply(ID, "k1", delay(45));
        TripService.ApplyResult replay = service.apply(ID, "k1", delay(45));
        assertTrue(replay.duplicate());
        assertEquals(first.update().id(), replay.update().id());
        assertEquals(1, service.updatesSince(ID, 0).size());
    }

    @Test
    void newKeyWithSameFactIsDroppedAsNoOp() {
        service.apply(ID, "k1", delay(45));
        TripService.ApplyResult again = service.apply(ID, "k2", delay(45));
        assertTrue(again.duplicate());
        assertNull(again.update());
        assertEquals(1, service.updatesSince(ID, 0).size());
        assertEquals(1, service.get(ID).version());
    }

    @Test
    void delayIsAbsoluteNotAdditiveAndCanClear() {
        service.apply(ID, "k1", delay(45));
        TripService.ApplyResult longer = service.apply(ID, "k2", delay(90));
        assertEquals(90, longer.trip().delayMinutes());
        TripService.ApplyResult onTime = service.apply(ID, "k3", delay(0));
        assertEquals(Trip.Status.SCHEDULED, onTime.trip().status());
        assertEquals("Departure is back on schedule.", onTime.update().message());
    }

    @Test
    void updatesSinceReturnsOnlyNewerVersions() {
        service.apply(ID, "k1", delay(30));
        service.apply(ID, "k2", new ChangeRequest(ChangeType.GATE, null, "C3", null, null, null));
        assertEquals(2, service.updatesSince(ID, 0).size());
        assertEquals(1, service.updatesSince(ID, 1).size());
        assertEquals(0, service.updatesSince(ID, 2).size());
    }

    @Test
    void cancelledFlightRejectsFurtherChanges() {
        service.apply(ID, "k1", new ChangeRequest(ChangeType.CANCEL, null, null, null, null, null));
        assertThrows(IllegalStateException.class, () -> service.apply(ID, "k2", delay(10)));
    }

    @Test
    void rejectsBadInput() {
        assertThrows(IllegalArgumentException.class, () -> delay(-1));
        assertThrows(IllegalArgumentException.class, () -> delay(5000));
        assertThrows(IllegalArgumentException.class, () -> new ChangeRequest(ChangeType.GATE, null, "b 12!", null, null, null));
        assertThrows(IllegalArgumentException.class, () -> service.apply(ID, " ", delay(5)));
        assertThrows(NoSuchElementException.class, () -> service.apply("nope", "k", delay(5)));
        assertNotNull(service.get(ID));
    }

    @Test
    void driverProgressesForwardWithEtaUpdates() {
        assertEquals("A driver has been assigned.", service.apply(ID, "d1", driver(DriverStatus.ASSIGNED, null)).update().message());
        assertEquals("Your driver is 12 min away.", service.apply(ID, "d2", driver(DriverStatus.EN_ROUTE, 12)).update().message());
        assertEquals("Your driver is 5 min away.", service.apply(ID, "d3", driver(DriverStatus.EN_ROUTE, 5)).update().message());
        TripService.ApplyResult arrived = service.apply(ID, "d4", driver(DriverStatus.ARRIVED, null));
        assertEquals(0, arrived.trip().driverEtaMinutes());
        assertEquals(4, service.updatesSince(ID, 0).size());
    }

    @Test
    void lateDriverMessageCannotMoveBackwards() {
        service.apply(ID, "d1", driver(DriverStatus.ARRIVED, null));
        TripService.ApplyResult late = service.apply(ID, "d2", driver(DriverStatus.EN_ROUTE, 9));
        assertTrue(late.duplicate());
        assertNull(late.update());
        assertEquals(DriverStatus.ARRIVED, service.get(ID).driverStatus());
    }

    @Test
    void driverRequestValidation() {
        assertThrows(IllegalArgumentException.class, () -> driver(null, null));
        assertThrows(IllegalArgumentException.class, () -> driver(DriverStatus.PENDING, null));
        assertThrows(IllegalArgumentException.class, () -> driver(DriverStatus.EN_ROUTE, null));
        assertThrows(IllegalArgumentException.class, () -> driver(DriverStatus.EN_ROUTE, 999));
    }
}
