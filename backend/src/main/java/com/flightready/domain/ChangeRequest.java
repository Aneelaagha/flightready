package com.flightready.domain;

import java.util.regex.Pattern;

/** A change reported by the airline feed. Delay is absolute minutes after schedule, so replays are harmless. */
public record ChangeRequest(ChangeType type, Integer delayMinutes, String gate, String terminal,
                            DriverStatus driverStatus, Integer driverEtaMinutes) {
    private static final Pattern CODE = Pattern.compile("[A-Z0-9]{1,4}");

    public ChangeRequest {
        if (type == null) throw new IllegalArgumentException("type is required");
        switch (type) {
            case DELAY -> {
                if (delayMinutes == null || delayMinutes < 0 || delayMinutes > 1440)
                    throw new IllegalArgumentException("delayMinutes must be 0-1440");
            }
            case GATE -> requireCode(gate, "gate");
            case TERMINAL -> requireCode(terminal, "terminal");
            case DRIVER -> {
                if (driverStatus == null || driverStatus == DriverStatus.PENDING)
                    throw new IllegalArgumentException("driverStatus must be ASSIGNED, EN_ROUTE or ARRIVED");
                if (driverStatus == DriverStatus.EN_ROUTE
                        && (driverEtaMinutes == null || driverEtaMinutes < 0 || driverEtaMinutes > 240))
                    throw new IllegalArgumentException("driverEtaMinutes must be 0-240 when EN_ROUTE");
            }
            case CANCEL -> { }
        }
    }

    private static void requireCode(String value, String name) {
        if (value == null || !CODE.matcher(value).matches())
            throw new IllegalArgumentException(name + " must be 1-4 characters, A-Z or 0-9");
    }
}
