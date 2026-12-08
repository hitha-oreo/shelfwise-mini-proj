package com.shelfwise.controller;

import com.shelfwise.config.LibraryProperties;
import com.shelfwise.dto.DashboardStats;
import com.shelfwise.model.MemberType;
import com.shelfwise.service.DashboardService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class DashboardController {

    private final DashboardService service;
    private final LibraryProperties props;

    public DashboardController(DashboardService service, LibraryProperties props) {
        this.service = service;
        this.props = props;
    }

    @GetMapping("/dashboard")
    public DashboardStats dashboard() {
        return service.stats();
    }

    /** Library rules shown in the UI. */
    @GetMapping("/rules")
    public Map<String, Object> rules() {
        Map<String, Integer> limits = new LinkedHashMap<>();
        Arrays.stream(MemberType.values()).forEach(t -> limits.put(t.name(), t.getMaxLoans()));
        return Map.of(
                "loanDays", props.loanDays(),
                "finePerDay", props.finePerDay(),
                "maxLoans", limits
        );
    }
}
