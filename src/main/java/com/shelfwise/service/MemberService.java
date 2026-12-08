package com.shelfwise.service;

import com.shelfwise.exception.BusinessException;
import com.shelfwise.exception.NotFoundException;
import com.shelfwise.model.LoanStatus;
import com.shelfwise.model.Member;
import com.shelfwise.repository.LoanRepository;
import com.shelfwise.repository.MemberRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class MemberService {

    private final MemberRepository members;
    private final LoanRepository loans;

    public MemberService(MemberRepository members, LoanRepository loans) {
        this.members = members;
        this.loans = loans;
    }

    @Transactional(readOnly = true)
    public List<Member> search(String q) {
        return members.search(q == null ? "" : q.trim());
    }

    @Transactional(readOnly = true)
    public Member get(Long id) {
        return members.findById(id).orElseThrow(() -> new NotFoundException("Member #" + id + " not found"));
    }

    @Transactional
    public Member create(Member input) {
        String email = input.getEmail().trim().toLowerCase();
        if (members.existsByEmailIgnoreCase(email)) {
            throw new BusinessException("A member with email " + email + " already exists");
        }
        input.setId(null);
        input.setEmail(email);
        input.setActive(true);
        Member saved = members.save(input);
        saved.setMemberCode(String.format("SW-%04d", saved.getId()));
        return saved;
    }

    @Transactional
    public Member update(Long id, Member input) {
        Member m = get(id);
        String email = input.getEmail().trim().toLowerCase();
        if (members.existsByEmailIgnoreCaseAndIdNot(email, id)) {
            throw new BusinessException("Another member already uses " + email);
        }
        m.setFullName(input.getFullName().trim());
        m.setEmail(email);
        m.setPhone(input.getPhone());
        m.setType(input.getType());
        m.setDepartment(input.getDepartment());
        return m;
    }

    @Transactional
    public Member setActive(Long id, boolean active) {
        Member m = get(id);
        if (!active && loans.countByMemberIdAndStatus(id, LoanStatus.ISSUED) > 0) {
            throw new BusinessException(m.getFullName() + " still has books out. Return them first.");
        }
        m.setActive(active);
        return m;
    }

    @Transactional
    public void delete(Long id) {
        Member m = get(id);
        if (loans.countByMemberId(id) > 0) {
            throw new BusinessException(m.getFullName() + " has loan history. Deactivate the member instead.");
        }
        members.delete(m);
    }
}
