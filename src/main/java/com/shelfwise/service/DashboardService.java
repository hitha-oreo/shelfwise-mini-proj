package com.shelfwise.service;

import com.shelfwise.dto.DashboardStats;
import com.shelfwise.dto.LoanView;
import com.shelfwise.model.Loan;
import com.shelfwise.model.LoanStatus;
import com.shelfwise.repository.BookRepository;
import com.shelfwise.repository.LoanRepository;
import com.shelfwise.repository.MemberRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.*;

@Service
public class DashboardService {

    private final BookRepository books;
    private final MemberRepository members;
    private final LoanRepository loans;
    private final LoanService loanService;

    public DashboardService(BookRepository books, MemberRepository members,
                            LoanRepository loans, LoanService loanService) {
        this.books = books;
        this.members = members;
        this.loans = loans;
        this.loanService = loanService;
    }

    @Transactional(readOnly = true)
    public DashboardStats stats() {
        LocalDate today = loanService.today();

        List<LoanView> overdue = loans
                .findByStatusAndDueDateBeforeOrderByDueDateAsc(LoanStatus.ISSUED, today)
                .stream().map(loanService::view).toList();
        long pending = overdue.stream().mapToLong(LoanView::fine).sum();

        var genres = books.countByGenre().stream()
                .map(g -> new DashboardStats.GenreSlice(g.getGenre(), g.getTitles())).toList();

        var top = loans.findTopBooks(PageRequest.of(0, 5)).stream()
                .map(t -> new DashboardStats.TopBook(t.getBookId(), t.getTitle(), t.getAuthor(), t.getLoans()))
                .toList();

        var recent = loans.findTop8ByOrderByIdDesc().stream().map(loanService::view).toList();

        return new DashboardStats(
                books.count(),
                books.sumTotalCopies(),
                books.sumAvailableCopies(),
                members.countByActiveTrue(),
                loans.countByStatus(LoanStatus.ISSUED),
                overdue.size(),
                loans.sumCollectedFines(),
                pending,
                genres,
                top,
                loansByMonth(today),
                recent,
                overdue
        );
    }

    /** Loans issued in each of the last 6 months (oldest first). */
    private List<DashboardStats.MonthBar> loansByMonth(LocalDate today) {
        YearMonth current = YearMonth.from(today);
        YearMonth first = current.minusMonths(5);
        Map<YearMonth, Long> counts = new LinkedHashMap<>();
        for (int i = 0; i < 6; i++) counts.put(first.plusMonths(i), 0L);

        for (Loan l : loans.findByIssueDateGreaterThanEqual(first.atDay(1))) {
            counts.computeIfPresent(YearMonth.from(l.getIssueDate()), (k, v) -> v + 1);
        }
        List<DashboardStats.MonthBar> bars = new ArrayList<>();
        counts.forEach((ym, n) -> bars.add(new DashboardStats.MonthBar(
                ym.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH), n)));
        return bars;
    }
}
