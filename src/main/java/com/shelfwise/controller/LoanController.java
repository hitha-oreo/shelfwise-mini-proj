package com.shelfwise.controller;

import com.shelfwise.dto.IssueRequest;
import com.shelfwise.dto.LoanView;
import com.shelfwise.service.LoanService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/loans")
public class LoanController {

    private final LoanService service;

    public LoanController(LoanService service) {
        this.service = service;
    }

    /** filter = all | active | overdue | returned */
    @GetMapping
    public List<LoanView> list(@RequestParam(defaultValue = "all") String filter) {
        return service.list(filter);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public LoanView issue(@Valid @RequestBody IssueRequest request) {
        return service.issue(request);
    }

    @PostMapping("/{id}/return")
    public LoanView returnBook(@PathVariable Long id) {
        return service.returnBook(id);
    }

    @PostMapping("/{id}/renew")
    public LoanView renew(@PathVariable Long id) {
        return service.renew(id);
    }
}
