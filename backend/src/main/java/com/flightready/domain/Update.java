package com.flightready.domain;

import java.time.Instant;

/** One passenger notification. The id is what clients use to ignore repeats. */
public record Update(String id, String tripId, long version, String kind, String message, Instant createdAt) { }
