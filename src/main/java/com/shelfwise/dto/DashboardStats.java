package com.shelfwise.dto;

import java.util.List;

public record DashboardStats(
        long titles,
        long totalCopies,
        long availableCopies,
        long members,
        long activeLoans,
        long overdueLoans,
        long finesCollected,
        long finesPending,
        List<GenreSlice> genres,
        List<TopBook> topBooks,
        List<MonthBar> loansByMonth,
        List<LoanView> recent,
        List<LoanView> overdue
) {
    public record GenreSlice(String genre, long titles) {}
    public record TopBook(Long bookId, String title, String author, long loans) {}
    public record MonthBar(String month, long loans) {}
}
