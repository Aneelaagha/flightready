package com.flightready.domain;

import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

/**
 * In-memory itinerary store. Every change carries an idempotency key, so a retried or duplicated
 * airline message never creates a second notification. Changes that alter nothing are also dropped.
 */
public final class TripService {
    private static final int MAX_KEYS = 5000;
    private static final int MAX_UPDATES = 500;

    public record ApplyResult(Trip trip, Update update, boolean duplicate) { }

    private final Clock clock;
    private final Map<String, Trip> trips = new HashMap<>();
    private final Map<String, List<Update>> updates = new HashMap<>();
    private final Map<String, Update> keys = new LinkedHashMap<>(16, 0.75f, false) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Update> eldest) {
            return size() > MAX_KEYS;
        }
    };

    public TripService(Clock clock) {
        this.clock = clock;
    }

    public synchronized void reset(Trip seed) {
        trips.clear();
        updates.clear();
        keys.clear();
        trips.put(seed.id(), seed);
    }

    public synchronized Trip get(String tripId) {
        Trip trip = trips.get(tripId);
        if (trip == null) throw new NoSuchElementException("unknown trip");
        return trip;
    }

    public synchronized List<Update> updatesSince(String tripId, long since) {
        get(tripId);
        return updates.getOrDefault(tripId, List.of()).stream().filter(u -> u.version() > since).toList();
    }

    public synchronized ApplyResult apply(String tripId, String key, ChangeRequest change) {
        if (key == null || key.isBlank() || key.length() > 100)
            throw new IllegalArgumentException("Idempotency-Key is required (max 100 characters)");
        Trip current = get(tripId);
        String storedKey = tripId + "|" + key;
        if (keys.containsKey(storedKey)) return new ApplyResult(current, keys.get(storedKey), true);
        if (current.status() == Trip.Status.CANCELLED) throw new IllegalStateException("flight is cancelled");

        Trip next = switch (change.type()) {
            case DELAY -> current.withDelay(change.delayMinutes());
            case GATE -> current.withGate(change.gate());
            case TERMINAL -> current.withTerminal(change.terminal());
            case DRIVER -> current.withDriver(change.driverStatus(),
                    change.driverEtaMinutes() == null ? 0 : change.driverEtaMinutes());
            case CANCEL -> current.cancelled();
        };
        if (next == current) {            // already true: nothing to tell the passenger
            keys.put(storedKey, null);
            return new ApplyResult(current, null, true);
        }
        Update update = new Update(UUID.randomUUID().toString(), tripId, next.version(),
                change.type().name(), message(change, next), clock.instant());
        trips.put(tripId, next);
        List<Update> list = updates.computeIfAbsent(tripId, id -> new ArrayList<>());
        list.add(update);
        if (list.size() > MAX_UPDATES) list.remove(0);
        keys.put(storedKey, update);
        return new ApplyResult(next, update, false);
    }

    private static String message(ChangeRequest change, Trip trip) {
        return switch (change.type()) {
            case DELAY -> trip.delayMinutes() > 0
                    ? "Departure delayed " + trip.delayMinutes() + " min." : "Departure is back on schedule.";
            case GATE -> "Gate changed to " + trip.gate() + ".";
            case TERMINAL -> "Terminal changed to " + trip.terminal() + ".";
            case DRIVER -> switch (trip.driverStatus()) {
                case EN_ROUTE -> "Your driver is " + trip.driverEtaMinutes() + " min away.";
                case ARRIVED -> "Your driver has arrived.";
                default -> "A driver has been assigned.";
            };
            case CANCEL -> "Flight cancelled. Your driver has been told.";
        };
    }
}
