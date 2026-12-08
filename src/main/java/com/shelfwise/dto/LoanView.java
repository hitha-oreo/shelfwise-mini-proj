package com.shelfwise.dto;

import com.shelfwise.model.Loan;
import com.shelfwise.model.LoanStatus;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** What the frontend sees for a loan, including live overdue/fine info. */
public record LoanView(
        Long id,
        Long bookId,
        String bookTitle,
        String bookAuthor,
        String bookGenre,
        Long memberId,
        String memberName,
        String memberCode,
        LocalDate issueDate,
        LocalDate dueDate,
        LocalDate returnDate,
        LoanStatus status,
        int renewals,
        boolean overdue,
        long daysLate,
        long daysLeft,
        int fine
) {
    public static LoanView from(Loan l, LocalDate today, int finePerDay) {
        LocalDate end = l.getStatus() == LoanStatus.RETURNED ? l.getReturnDate() : today;
        long late = Math.max(0, ChronoUnit.DAYS.between(l.getDueDate(), end));
        long left = l.getStatus() == LoanStatus.ISSUED ? ChronoUnit.DAYS.between(today, l.getDueDate()) : 0;
        int fine = l.getStatus() == LoanStatus.RETURNED ? l.getFine() : (int) (late * finePerDay);
        return new LoanView(
                l.getId(),
                l.getBook().getId(), l.getBook().getTitle(), l.getBook().getAuthor(), l.getBook().getGenre(),
                l.getMember().getId(), l.getMember().getFullName(), l.getMember().getMemberCode(),
                l.getIssueDate(), l.getDueDate(), l.getReturnDate(), l.getStatus(), l.getRenewals(),
                l.getStatus() == LoanStatus.ISSUED && late > 0, late, left, fine);
    }
}
