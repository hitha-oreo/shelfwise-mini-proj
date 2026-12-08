package com.shelfwise;

import com.shelfwise.dto.LoanView;
import com.shelfwise.model.*;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;

/** Unit tests for the fine / overdue maths (no database needed). */
class LoanViewTest {

    private Loan loan(LocalDate issued, LocalDate due) {
        Book b = new Book("1", "T", "A", "G", 2020, "X", 1, null);
        Member m = new Member("N", "n@x.com", null, MemberType.STUDENT, null);
        return new Loan(b, m, issued, due);
    }

    @Test
    void onTimeLoanHasNoFine() {
        LocalDate today = LocalDate.of(2026, 12, 8);
        LoanView v = LoanView.from(loan(today.minusDays(3), today.plusDays(11)), today, 5);
        assertFalse(v.overdue());
        assertEquals(0, v.fine());
        assertEquals(11, v.daysLeft());
    }

    @Test
    void overdueLoanAccruesFinePerDay() {
        LocalDate today = LocalDate.of(2026, 12, 8);
        LoanView v = LoanView.from(loan(today.minusDays(20), today.minusDays(6)), today, 5);
        assertTrue(v.overdue());
        assertEquals(6, v.daysLate());
        assertEquals(30, v.fine());
    }

    @Test
    void returnedLoanShowsChargedFine() {
        LocalDate today = LocalDate.of(2026, 12, 8);
        Loan l = loan(today.minusDays(30), today.minusDays(16));
        l.setStatus(LoanStatus.RETURNED);
        l.setReturnDate(today.minusDays(10));
        l.setFine(30);
        LoanView v = LoanView.from(l, today, 5);
        assertFalse(v.overdue());
        assertEquals(30, v.fine());
    }
}
