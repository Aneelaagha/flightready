package com.flightready;

import com.flightready.domain.ChangeRequest;
import com.flightready.domain.DemoData;
import com.flightready.domain.Trip;
import com.flightready.domain.TripService;
import com.flightready.domain.Update;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.converter.HttpMessageNotReadableException;

@RestController
@RequestMapping("/api/trips")
public class TripController {
    private final TripService service;
    private final Clock clock;

    public TripController(TripService service, Clock clock) {
        this.service = service;
        this.clock = clock;
    }

    @GetMapping("/{id}")
    public Trip trip(@PathVariable String id) {
        return service.get(id);
    }

    /** Sync feed: everything newer than the client's last seen version. */
    @GetMapping("/{id}/updates")
    public Map<String, Object> updates(@PathVariable String id, @RequestParam(defaultValue = "0") long since) {
        List<Update> list = service.updatesSince(id, since);
        return Map.of("updates", list, "version", service.get(id).version());
    }

    /** Airline-feed entry point. Replays with the same Idempotency-Key return the original result. */
    @PostMapping("/{id}/changes")
    public TripService.ApplyResult change(@PathVariable String id,
                                          @RequestHeader("Idempotency-Key") String key,
                                          @RequestBody ChangeRequest change) {
        return service.apply(id, key, change);
    }

    /** Demo only: put the sample trip back to its starting state. */
    @PostMapping("/{id}/reset")
    public Trip reset(@PathVariable String id) {
        service.get(id);
        service.reset(DemoData.seed(clock));
        return service.get(id);
    }

    @ExceptionHandler({IllegalArgumentException.class, HttpMessageNotReadableException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String, String> badRequest(Exception e) {
        return Map.of("error", e instanceof IllegalArgumentException ? e.getMessage() : "invalid request body");
    }

    @ExceptionHandler(NoSuchElementException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    Map<String, String> notFound(Exception e) {
        return Map.of("error", e.getMessage());
    }

    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    Map<String, String> conflict(Exception e) {
        return Map.of("error", e.getMessage());
    }
}
