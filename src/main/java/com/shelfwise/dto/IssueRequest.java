package com.shelfwise.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** Body for POST /api/loans. "days" is optional; the default loan period is used when missing. */
public record IssueRequest(
        @NotNull(message = "Choose a book") Long bookId,
        @NotNull(message = "Choose a member") Long memberId,
        @Min(value = 1, message = "At least 1 day") @Max(value = 60, message = "At most 60 days") Integer days
) {}
