package com.shelfwise.service;

import com.shelfwise.config.LibraryProperties;
import com.shelfwise.dto.IssueRequest;
import com.shelfwise.dto.LoanView;
import com.shelfwise.exception.BusinessException;
import com.shelfwise.exception.NotFoundException;
import com.shelfwise.model.Book;
import com.shelfwise.model.Loan;
import com.shelfwise.model.LoanStatus;
import com.shelfwise.model.Member;
import com.shelfwise.repository.LoanRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

/** All circulation rules live here: issue, return, renew, fines. */
@Service
public class LoanService {

    public static final int MAX_RENEWALS = 1;

    private final LoanRepository loans;
    private final BookService bookService;
    private final MemberService memberService;
    private final LibraryProperties props;
    private final Clock clock;

    public LoanService(LoanRepository loans, BookService bookService, MemberService memberService,
                       LibraryProperties props, Clock clock) {
        this.loans = loans;
        this.bookService = bookService;
        this.memberService = memberService;
        this.props = props;
        this.clock = clock;
    }

    public LocalDate today() {
        return LocalDate.now(clock);
    }

    public LoanView view(Loan loan) {
        return LoanView.from(loan, today(), props.finePerDay());
    }

    @Transactional(readOnly = true)
    public List<LoanView> list(String filter) {
        LocalDate today = today();
        List<Loan> result = switch (filter == null ? "all" : filter.toLowerCase()) {
            case "active" -> loans.findByStatusOrderByDueDateAsc(LoanStatus.ISSUED);
            case "overdue" -> loans.findByStatusAndDueDateBeforeOrderByDueDateAsc(LoanStatus.ISSUED, today);
            case "returned" -> loans.findByStatusOrderByDueDateAsc(LoanStatus.RETURNED);
            default -> loans.findAllByOrderByIdDesc();
        };
        return result.stream().map(this::view).toList();
    }

    @Transactional(readOnly = true)
    public List<LoanView> forMember(Long memberId) {
        memberService.get(memberId);
        return loans.findByMemberIdOrderByIdDesc(memberId).stream().map(this::view).toList();
    }

    @Transactional
    public LoanView issue(IssueRequest req) {
        Book book = bookService.get(req.bookId());
        Member member = memberService.get(req.memberId());

        if (!member.isActive()) {
            throw new BusinessException(member.getFullName() + "'s membership is inactive");
        }
        if (book.getAvailableCopies() <= 0) {
            throw new BusinessException("No copies of \"" + book.getTitle() + "\" are available right now");
        }
        long active = loans.countByMemberIdAndStatus(member.getId(), LoanStatus.ISSUED);
        int limit = member.getType().getMaxLoans();
        if (active >= limit) {
            throw new BusinessException(member.getFullName() + " already has " + active
                    + " books (limit for " + member.getType().name().toLowerCase() + "s is " + limit + ")");
        }
        boolean hasOverdue = loans.findActiveForMember(member.getId(), LoanStatus.ISSUED).stream()
                .anyMatch(l -> l.getDueDate().isBefore(today()));
        if (hasOverdue) {
            throw new BusinessException(member.getFullName() + " has an overdue book. Return it before borrowing more.");
        }
        if (loans.existsByBookIdAndMemberIdAndStatus(book.getId(), member.getId(), LoanStatus.ISSUED)) {
            throw new BusinessException(member.getFullName() + " already has a copy of this book");
        }

        int days = req.days() != null ? req.days() : props.loanDays();
        LocalDate today = today();
        book.setAvailableCopies(book.getAvailableCopies() - 1);
        Loan loan = loans.save(new Loan(book, member, today, today.plusDays(days)));
        return view(loan);
    }

    @Transactional
    public LoanView returnBook(Long loanId) {
        Loan loan = get(loanId);
        if (loan.getStatus() == LoanStatus.RETURNED) {
            throw new BusinessException("This loan was already returned on " + loan.getReturnDate());
        }
        LocalDate today = today();
        long late = Math.max(0, ChronoUnit.DAYS.between(loan.getDueDate(), today));
        loan.setFine((int) (late * props.finePerDay()));
        loan.setReturnDate(today);
        loan.setStatus(LoanStatus.RETURNED);
        Book book = loan.getBook();
        book.setAvailableCopies(Math.min(book.getTotalCopies(), book.getAvailableCopies() + 1));
        return view(loan);
    }

    @Transactional
    public LoanView renew(Long loanId) {
        Loan loan = get(loanId);
        if (loan.getStatus() != LoanStatus.ISSUED) {
            throw new BusinessException("Only books that are currently out can be renewed");
        }
        if (loan.getDueDate().isBefore(today())) {
            throw new BusinessException("Overdue books can't be renewed. Return it and settle the fine first.");
        }
        if (loan.getRenewals() >= MAX_RENEWALS) {
            throw new BusinessException("This loan has already been renewed " + MAX_RENEWALS + " time(s)");
        }
        loan.setDueDate(loan.getDueDate().plusDays(props.loanDays()));
        loan.setRenewals(loan.getRenewals() + 1);
        return view(loan);
    }

    private Loan get(Long id) {
        return loans.findById(id).orElseThrow(() -> new NotFoundException("Loan #" + id + " not found"));
    }
}
