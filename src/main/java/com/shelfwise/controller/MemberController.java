package com.shelfwise.controller;

import com.shelfwise.dto.LoanView;
import com.shelfwise.model.Member;
import com.shelfwise.service.LoanService;
import com.shelfwise.service.MemberService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/members")
public class MemberController {

    private final MemberService service;
    private final LoanService loanService;

    public MemberController(MemberService service, LoanService loanService) {
        this.service = service;
        this.loanService = loanService;
    }

    @GetMapping
    public List<Member> list(@RequestParam(defaultValue = "") String q) {
        return service.search(q);
    }

    @GetMapping("/{id}")
    public Member get(@PathVariable Long id) {
        return service.get(id);
    }

    @GetMapping("/{id}/loans")
    public List<LoanView> loans(@PathVariable Long id) {
        return loanService.forMember(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Member create(@Valid @RequestBody Member member) {
        return service.create(member);
    }

    @PutMapping("/{id}")
    public Member update(@PathVariable Long id, @Valid @RequestBody Member member) {
        return service.update(id, member);
    }

    @PatchMapping("/{id}/active")
    public Member setActive(@PathVariable Long id, @RequestParam boolean value) {
        return service.setActive(id, value);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }
}
